import { jest } from '@jest/globals';
import { ProjectContext } from '../src/core/context.js';
import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';

// Mock fs module
jest.mock('fs/promises');
jest.mock('fs', () => ({
  existsSync: jest.fn()
}));

describe('ProjectContext', () => {
  let context;
  const testDir = '/test/project';

  beforeEach(() => {
    jest.clearAllMocks();
    context = new ProjectContext(testDir);
  });

  describe('findProjectRoot', () => {
    it('should find project root with package.json', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('package.json');
      });

      const root = await context.findProjectRoot(testDir);
      expect(root).toBe(testDir);
    });

    it('should find project root with .git directory', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('.git');
      });

      const root = await context.findProjectRoot(testDir);
      expect(root).toBe(testDir);
    });

    it('should walk up directory tree to find root', async () => {
      let callCount = 0;
      existsSync.mockImplementation((path) => {
        callCount++;
        // Return true on third call (parent directory)
        return callCount === 3 && path.includes('.git');
      });

      const root = await context.findProjectRoot('/test/project/src/components');
      expect(root).toBeTruthy();
    });

    it('should return current directory if no project root found', async () => {
      existsSync.mockReturnValue(false);

      const root = await context.findProjectRoot(testDir);
      expect(root).toBe(testDir);
    });
  });

  describe('detectProjectType', () => {
    it('should detect Node.js project', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('package.json');
      });

      fs.readFile.mockResolvedValue(JSON.stringify({
        dependencies: {},
        devDependencies: {}
      }));

      const type = await context.detectProjectType();
      expect(type).toBe('node');
    });

    it('should detect React project', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('package.json');
      });

      fs.readFile.mockResolvedValue(JSON.stringify({
        dependencies: {
          'react': '^18.0.0',
          'react-dom': '^18.0.0'
        }
      }));

      const type = await context.detectProjectType();
      expect(type).toBe('react');
    });

    it('should detect Python project', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('requirements.txt');
      });

      const type = await context.detectProjectType();
      expect(type).toBe('python');
    });

    it('should detect Java project', async () => {
      existsSync.mockImplementation((path) => {
        return path.includes('pom.xml');
      });

      const type = await context.detectProjectType();
      expect(type).toBe('java');
    });

    it('should return generic for unknown project type', async () => {
      existsSync.mockReturnValue(false);

      const type = await context.detectProjectType();
      expect(type).toBe('generic');
    });
  });

  describe('initializeKiroDirectory', () => {
    it('should create .kiro directory structure', async () => {
      existsSync.mockReturnValue(false);
      fs.mkdir.mockResolvedValue();
      fs.writeFile.mockResolvedValue();

      await context.initializeKiroDirectory();

      // Check directories created
      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('.kiro'),
        { recursive: true }
      );
      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('hooks'),
        { recursive: true }
      );
      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('specs'),
        { recursive: true }
      );
      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('steering'),
        { recursive: true }
      );

      // Check files created
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('config.json'),
        expect.any(String)
      );
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('terminal-integration.js'),
        expect.any(String)
      );
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('cli-enhancement.md'),
        expect.any(String)
      );
    });

    it('should throw error if directory exists without force', async () => {
      existsSync.mockReturnValue(true);

      await expect(context.initializeKiroDirectory()).rejects.toThrow(
        'Kiro directory already exists'
      );
    });

    it('should reinitialize with force flag', async () => {
      existsSync.mockReturnValue(true);
      fs.mkdir.mockResolvedValue();
      fs.writeFile.mockResolvedValue();

      await context.initializeKiroDirectory(true);
      expect(fs.writeFile).toHaveBeenCalled();
    });
  });

  describe('config management', () => {
    const mockConfig = {
      version: '1.0.0',
      projectName: 'test-project',
      preferences: {
        outputFormat: 'pretty',
        colorOutput: true
      }
    };

    beforeEach(() => {
      context.config = mockConfig;
    });

    it('should get config value by key', async () => {
      const value = await context.getConfig('preferences.outputFormat');
      expect(value).toBe('pretty');
    });

    it('should return null for non-existent key', async () => {
      const value = await context.getConfig('nonexistent.key');
      expect(value).toBeNull();
    });

    it('should set config value', async () => {
      fs.writeFile.mockResolvedValue();
      
      await context.setConfig('preferences.outputFormat', 'json');
      expect(context.config.preferences.outputFormat).toBe('json');
      expect(fs.writeFile).toHaveBeenCalled();
    });

    it('should create nested config structure', async () => {
      fs.writeFile.mockResolvedValue();
      
      await context.setConfig('new.nested.value', 'test');
      expect(context.config.new.nested.value).toBe('test');
    });
  });

  describe('file operations', () => {
    it('should get file content', async () => {
      fs.readFile.mockResolvedValue('file content');
      existsSync.mockReturnValue(true);

      const content = await context.getFileContent('test.js');
      expect(content).toBe('file content');
    });

    it('should throw error for non-existent file', async () => {
      existsSync.mockReturnValue(false);

      await expect(context.getFileContent('nonexistent.js')).rejects.toThrow(
        'File not found'
      );
    });
  });

  describe('specs management', () => {
    it('should load specs from directory', async () => {
      existsSync.mockReturnValue(true);
      fs.readdir.mockResolvedValue(['spec1.md', 'spec2.json']);
      fs.readFile.mockImplementation((path) => {
        if (path.includes('spec1.md')) return Promise.resolve('# Spec 1');
        if (path.includes('spec2.json')) return Promise.resolve('{"name": "spec2"}');
      });

      const specs = await context.loadSpecs();
      expect(specs).toHaveProperty('spec1');
      expect(specs).toHaveProperty('spec2');
      expect(specs.spec1).toBe('# Spec 1');
      expect(specs.spec2).toBe('{"name": "spec2"}');
    });

    it('should save markdown spec', async () => {
      fs.writeFile.mockResolvedValue();

      await context.saveSpec('new-spec', '# New Specification');
      
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('new-spec.md'),
        '# New Specification'
      );
    });

    it('should save JSON spec', async () => {
      fs.writeFile.mockResolvedValue();

      await context.saveSpec('new-spec', '{"type": "json"}');
      
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('new-spec.json'),
        '{"type": "json"}'
      );
    });
  });
});

describe('Integration Tests', () => {
  // These would be actual integration tests with a real file system
  // Skipped in unit tests but important for full testing
  
  it.skip('should initialize real project structure', async () => {
    // Would test with actual file system
  });

  it.skip('should detect real project types correctly', async () => {
    // Would test with various real project structures
  });

  it.skip('should handle concurrent operations safely', async () => {
    // Would test thread safety and concurrent access
  });
});