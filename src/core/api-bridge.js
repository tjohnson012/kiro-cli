import fetch from 'node-fetch';
import chalk from 'chalk';
import ora from 'ora';
import { EventEmitter } from 'events';

export class KiroAPIBridge extends EventEmitter {
  constructor(requestManager) {
    super();
    this.requestManager = requestManager;
    this.apiEndpoint = process.env.KIRO_API_ENDPOINT || 'https://api.kiro.aws.com';
    this.apiKey = process.env.KIRO_API_KEY || null;
    this.session = null;
    this.retryAttempts = 3;
    this.retryDelay = 1000; // ms
  }

  async authenticate() {
    if (this.session && this.session.expiresAt > Date.now()) {
      return true;
    }

    if (!this.apiKey) {
      throw new Error(
        'No API key found. Please set KIRO_API_KEY environment variable.\n' +
        'Get your API key from: https://kiro.aws.com/settings/api'
      );
    }

    try {
      const response = await fetch(`${this.apiEndpoint}/auth/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey
        },
        body: JSON.stringify({
          clientType: 'cli',
          version: '1.0.0'
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Authentication failed');
      }

      const data = await response.json();
      this.session = {
        token: data.token,
        expiresAt: Date.now() + (data.expiresIn * 1000)
      };

      this.emit('authenticated', this.session);
      return true;

    } catch (error) {
      throw new Error(`Authentication failed: ${error.message}`);
    }
  }

  async makeRequest(endpoint, options = {}) {
    await this.authenticate();

    const url = `${this.apiEndpoint}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.session.token}`,
      ...options.headers
    };

    let lastError;
    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        const response = await fetch(url, {
          ...options,
          headers
        });

        if (response.status === 429) {
          // Rate limited
          const retryAfter = response.headers.get('Retry-After') || 60;
          this.emit('rateLimited', { retryAfter });
          throw new Error(`Rate limited. Please wait ${retryAfter} seconds.`);
        }

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || `Request failed: ${response.status}`);
        }

        const data = await response.json();
        this.emit('requestComplete', { endpoint, data });
        return data;

      } catch (error) {
        lastError = error;
        
        if (attempt < this.retryAttempts) {
          await this.delay(this.retryDelay * attempt);
          continue;
        }
      }
    }

    throw lastError;
  }

  async askQuestion(question, context = {}) {
    const spinner = ora('Thinking...').start();
    
    try {
      // Check cache first
      const cached = await this.requestManager.getCached('ask', { question, context });
      if (cached) {
        spinner.succeed('Found cached response');
        return cached;
      }

      // Prepare context
      const requestBody = {
        prompt: question,
        context: {
          projectType: context.projectType,
          fileContent: context.fileContent,
          scope: context.scope,
          history: context.history || []
        },
        model: context.model || 'claude-3-opus',
        temperature: 0.7,
        maxTokens: 2000
      };

      spinner.text = 'Sending request to Kiro...';
      
      const response = await this.makeRequest('/ai/ask', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });

      // Track usage
      await this.requestManager.trackRequest('ask', response.usage);
      
      // Cache response
      await this.requestManager.cache('ask', { question, context }, response);

      spinner.succeed('Response received');
      return response;

    } catch (error) {
      spinner.fail('Request failed');
      throw error;
    }
  }

  async generateCode(spec, options = {}) {
    const spinner = ora('Generating code from specification...').start();
    
    try {
      const requestBody = {
        specification: spec,
        targetLanguage: options.language || 'javascript',
        framework: options.framework,
        style: options.style || 'modern',
        includeTests: options.includeTests !== false,
        includeComments: options.includeComments !== false
      };

      const response = await this.makeRequest('/ai/generate', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });

      await this.requestManager.trackRequest('generate', response.usage);
      
      spinner.succeed('Code generated successfully');
      return response;

    } catch (error) {
      spinner.fail('Generation failed');
      throw error;
    }
  }

  async reviewCode(files, options = {}) {
    const spinner = ora('Reviewing code...').start();
    
    try {
      const requestBody = {
        files: files,
        reviewType: options.type || 'all',
        severity: options.severity || 'all',
        autoFix: options.fix || false
      };

      const response = await this.makeRequest('/ai/review', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });

      await this.requestManager.trackRequest('review', response.usage);
      
      spinner.succeed('Review complete');
      return response;

    } catch (error) {
      spinner.fail('Review failed');
      throw error;
    }
  }

  async debugError(errorInfo, options = {}) {
    const spinner = ora('Analyzing error...').start();
    
    try {
      const requestBody = {
        error: errorInfo.message,
        stack: errorInfo.stack,
        file: errorInfo.file,
        line: errorInfo.line,
        context: errorInfo.context,
        interactive: options.interactive || false
      };

      const response = await this.makeRequest('/ai/debug', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });

      await this.requestManager.trackRequest('debug', response.usage);
      
      spinner.succeed('Debug analysis complete');
      return response;

    } catch (error) {
      spinner.fail('Debug analysis failed');
      throw error;
    }
  }

  async optimizeCode(files, options = {}) {
    const spinner = ora('Analyzing code for optimizations...').start();
    
    try {
      const requestBody = {
        files: files,
        target: options.target || 'speed',
        profile: options.profile || false,
        preserveFunctionality: true
      };

      const response = await this.makeRequest('/ai/optimize', {
        method: 'POST',
        body: JSON.stringify(requestBody)
      });

      await this.requestManager.trackRequest('optimize', response.usage);
      
      spinner.succeed('Optimization analysis complete');
      return response;

    } catch (error) {
      spinner.fail('Optimization failed');
      throw error;
    }
  }

  async streamResponse(endpoint, requestBody, onChunk) {
    await this.authenticate();

    const response = await fetch(`${this.apiEndpoint}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.session.token}`,
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`Stream request failed: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            return;
          }
          try {
            const parsed = JSON.parse(data);
            onChunk(parsed);
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}