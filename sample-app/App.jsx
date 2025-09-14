import React, { useState, useEffect } from 'react';

// Sample React component with intentional optimization opportunities
// Perfect for demonstrating Kiro CLI's capabilities
export default function TodoApp() {
  const [todos, setTodos] = useState([]);
  const [filter, setFilter] = useState('all');
  const [inputValue, setInputValue] = useState('');

  // Intentional performance issue #1: No memoization
  const filteredTodos = todos.filter(todo => {
    if (filter === 'active') return !todo.completed;
    if (filter === 'completed') return todo.completed;
    return true;
  });

  // Intentional issue #2: Missing useCallback
  const addTodo = () => {
    if (inputValue.trim()) {
      setTodos([...todos, {
        id: Date.now(),
        text: inputValue,
        completed: false
      }]);
      setInputValue('');
    }
  };

  // Intentional issue #3: Direct DOM manipulation
  useEffect(() => {
    document.title = `Todos (${todos.length})`;
  }, [todos]);

  // Intentional issue #4: Inline function definitions
  return (
    <div className="todo-app">
      <h1>Todo List</h1>
      
      <div className="input-section">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && addTodo()}
          placeholder="What needs to be done?"
        />
        <button onClick={addTodo}>Add</button>
      </div>

      <div className="filters">
        <button onClick={() => setFilter('all')}>All</button>
        <button onClick={() => setFilter('active')}>Active</button>
        <button onClick={() => setFilter('completed')}>Completed</button>
      </div>

      <ul className="todo-list">
        {/* Intentional issue #5: Missing key prop best practice */}
        {filteredTodos.map(todo => (
          <li key={todo.id}>
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={() => {
                // Intentional issue #6: Inefficient state update
                const newTodos = [...todos];
                const index = newTodos.findIndex(t => t.id === todo.id);
                newTodos[index].completed = !newTodos[index].completed;
                setTodos(newTodos);
              }}
            />
            <span className={todo.completed ? 'completed' : ''}>
              {todo.text}
            </span>
            <button onClick={() => {
              // Intentional issue #7: No confirmation for delete
              setTodos(todos.filter(t => t.id !== todo.id));
            }}>
              Delete
            </button>
          </li>
        ))}
      </ul>

      {/* Intentional issue #8: Unnecessary re-renders */}
      <div className="stats">
        Total: {todos.length} | 
        Active: {todos.filter(t => !t.completed).length} |
        Completed: {todos.filter(t => t.completed).length}
      </div>
    </div>
  );
}

// This component has multiple optimization opportunities that Kiro CLI can identify:
// 1. useMemo for filteredTodos
// 2. useCallback for event handlers
// 3. Better key strategies
// 4. Immutable state updates
// 5. Component splitting for better performance
// 6. Memoization of computed values