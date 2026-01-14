import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const { user } = useAuth();

  const socketRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 10;
  const pingIntervalRef = useRef(null);
  const lastPongRef = useRef(Date.now());
  const isInitializingRef = useRef(false);

  // Cleanup function
  const cleanupSocket = useCallback(() => {
    console.log('Cleaning up socket connection');

    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }

    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    setSocket(null);
    setIsConnected(false);
    setConnectionStatus('disconnected');
    reconnectAttemptsRef.current = 0;
    lastPongRef.current = Date.now();
  }, []);

  // Initialize socket connection
  const initializeSocket = useCallback(() => {
    if (!user || isInitializingRef.current || socketRef.current) {
      return;
    }

    console.log('Initializing socket connection for user:', user.username);
    isInitializingRef.current = true;
    setConnectionStatus('connecting');

    const newSocket = io('http://localhost:5000', {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      auth: {
        userId: user._id,
        username: user.username
      },
      query: {
        userId: user._id,
        username: user.username
      }
    });

    // Connection established
    newSocket.on('connect', () => {
      console.log('Socket connected:', newSocket.id);
      setIsConnected(true);
      setConnectionStatus('connected');
      reconnectAttemptsRef.current = 0;
      lastPongRef.current = Date.now();
      isInitializingRef.current = false;

      // Start ping interval
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
      }

      pingIntervalRef.current = setInterval(() => {
        if (newSocket.connected) {
          newSocket.emit('ping', { timestamp: Date.now() });
          lastPongRef.current = Date.now();
        }
      }, 15000);
    });

    // Handle pong from server
    newSocket.on('pong', () => {
      lastPongRef.current = Date.now();
    });

    // Connection error
    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
      setConnectionStatus('error');
      isInitializingRef.current = false;
    });

    // Reconnecting
    newSocket.on('reconnecting', (attempt) => {
      console.log(`Reconnecting attempt ${attempt}/${maxReconnectAttempts}`);
      setConnectionStatus('reconnecting');
      reconnectAttemptsRef.current = attempt;
    });

    // Reconnect failed
    newSocket.on('reconnect_failed', () => {
      console.error('Reconnection failed');
      setConnectionStatus('failed');
      cleanupSocket();
    });

    // Disconnected
    newSocket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      setIsConnected(false);
      setConnectionStatus('disconnected');

      if (reason === 'io server disconnect' || reason === 'transport close') {
        // Server initiated disconnect, try to reconnect
        setTimeout(() => {
          if (!socketRef.current && user) {
            initializeSocket();
          }
        }, 2000);
      }
    });

    socketRef.current = newSocket;
    setSocket(newSocket);

    return newSocket;
  }, [user, cleanupSocket]);

  // Effect to manage socket lifecycle
  useEffect(() => {
    if (!user) {
      cleanupSocket();
      return;
    }

    initializeSocket();

    // Check connection health periodically
    const healthCheckInterval = setInterval(() => {
      if (socketRef.current?.connected) {
        const timeSinceLastPong = Date.now() - lastPongRef.current;
        if (timeSinceLastPong > 30000) { // 30 seconds without pong
          console.warn('No pong received in 30s, reconnecting...');
          cleanupSocket();
          setTimeout(initializeSocket, 1000);
        }
      } else if (!isInitializingRef.current) {
        // Try to reconnect if disconnected and not already trying
        initializeSocket();
      }
    }, 10000); // Health check every 10 seconds

    return () => {
      clearInterval(healthCheckInterval);
      cleanupSocket();
    };
  }, [user, initializeSocket, cleanupSocket]);

  // Auto-reconnect on network recovery
  useEffect(() => {
    const handleOnline = () => {
      console.log('Network online, checking socket...');
      if (!socketRef.current && user) {
        setTimeout(initializeSocket, 1000);
      }
    };

    const handleOffline = () => {
      console.log('Network offline');
      setConnectionStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, initializeSocket]);

  const socketValue = {
    socket,
    isConnected,
    connectionStatus,
    reconnect: () => {
      cleanupSocket();
      setTimeout(initializeSocket, 500);
    }
  };

  return (
    <SocketContext.Provider value={socketValue}>
      {children}
    </SocketContext.Provider>
  );
};