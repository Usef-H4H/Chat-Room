import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { messagesApi } from '../utils/api';
import gsap from 'gsap';
import EmojiPicker from 'emoji-picker-react';
import Message from './Shared/Message';
import UserItem from './Shared/UserItem';
import '../styles/chat.css';

const Chat = () => {
  const { user, logout } = useAuth();
  const { socket, isConnected } = useSocket();

  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [activeRoom, setActiveRoom] = useState('general');
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(true);

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null); // Reference to messages container
  const typingTimeoutRef = useRef(null);
  const socketInitializedRef = useRef(false);
  const seenMessagesSentRef = useRef(new Set());
  const scrollDebounceRef = useRef(null); // For debouncing scroll

  // Simple scroll to bottom function
  const scrollToBottom = useCallback((smooth = false) => {
    if (scrollDebounceRef.current) {
      clearTimeout(scrollDebounceRef.current);
    }

    scrollDebounceRef.current = setTimeout(() => {
      if (messagesContainerRef.current && messagesEndRef.current) {
        const container = messagesContainerRef.current;
        const scrollHeight = container.scrollHeight;
        const clientHeight = container.clientHeight;

        // Calculate the bottom position
        const bottomPosition = scrollHeight - clientHeight;

        // Scroll to bottom with simple assignment (no animation)
        container.scrollTop = bottomPosition;

        // If smooth scroll is requested, do it after the initial jump
        if (smooth) {
          setTimeout(() => {
            container.scrollTop = bottomPosition;
          }, 10);
        }
      }
    }, 50);
  }, []);

  // Load messages from database
  const loadMessages = useCallback(async (roomId = activeRoom) => {
    try {
      setLoadingMessages(true);
      const response = await messagesApi.getRoomMessages(roomId, 50, 0);
      if (response.data.success) {
        setMessages(response.data.messages);

        // Mark messages as seen
        markMessagesAsSeen(response.data.messages);

        // Scroll to bottom on initial load
        setTimeout(() => {
          scrollToBottom();
        }, 100);

        // Animate messages on load
        setTimeout(() => {
          gsap.fromTo('.message',
            { y: 20, opacity: 0 },
            { y: 0, opacity: 1, stagger: 0.05, duration: 0.3, ease: 'power2.out' }
          );
        }, 100);
      }
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      setLoadingMessages(false);
    }
  }, [activeRoom, scrollToBottom]);

  // Mark messages as seen
  const markMessagesAsSeen = useCallback((messagesList) => {
    const unseenMessages = messagesList.filter(msg =>
      !msg.isOwn &&
      msg.status !== 'seen' &&
      msg.senderId?._id !== user?._id
    );

    unseenMessages.forEach(msg => {
      if (!seenMessagesSentRef.current.has(msg._id)) {
        seenMessagesSentRef.current.add(msg._id);

        // Update via API
        messagesApi.updateMessageStatus(msg._id, 'seen').catch(console.error);

        // Send via socket
        if (socket && isConnected) {
          socket.emit('message-seen', {
            messageId: msg._id,
            roomId: activeRoom,
            userId: user?._id
          });
        }
      }
    });
  }, [socket, isConnected, activeRoom, user?._id]);

  // Load users from database
  const loadUsers = useCallback(async () => {
    try {
      setLoadingUsers(true);
      const response = await messagesApi.getAllUsers();
      if (response.data.success) {
        setUsers(response.data.users);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  // Initial load effect
  useEffect(() => {
    console.log('Initial load - loading users and messages');
    loadUsers();
    loadMessages();
  }, []);

  // Mark messages as seen when component mounts or active room changes
  useEffect(() => {
    if (messages.length > 0) {
      markMessagesAsSeen(messages);
    }
  }, [messages, markMessagesAsSeen]);

  // Socket connection effect
  useEffect(() => {
    if (!socket || !isConnected || socketInitializedRef.current) return;

    console.log('Setting up socket listeners');
    socketInitializedRef.current = true;

    // Join the active room
    socket.emit('join-room', activeRoom);

    // Listen for new messages
    const handleNewMessage = (message) => {
      setMessages(prev => [...prev, message]);

      // Simply scroll to bottom when new message arrives
      setTimeout(() => {
        scrollToBottom();
      }, 50);

      // Mark as seen if it's not our own message
      if (message.senderId?._id !== user?._id) {
        setTimeout(() => {
          markMessagesAsSeen([message]);
        }, 1000);
      }

      // Animate new message
      setTimeout(() => {
        const newMsgElement = document.getElementById(`msg-${message._id}`);
        if (newMsgElement) {
          gsap.fromTo(newMsgElement,
            { scale: 0.8, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(1.7)' }
          );
        }
      }, 100);
    };

    // Listen for typing indicators
    const handleTyping = (data) => {
      if (data.isTyping) {
        setTypingUsers(prev => {
          const newTypingUsers = [...prev];
          if (!newTypingUsers.includes(data.username)) {
            newTypingUsers.push(data.username);
          }
          return newTypingUsers;
        });
      } else {
        setTypingUsers(prev => prev.filter(username => username !== data.username));
      }
    };

    // Listen for message reactions
    const handleMessageReacted = (data) => {
      setMessages(prev => prev.map(msg => {
        if (msg._id === data.messageId) {
          const newReactions = { ...msg.reactions };
          if (!newReactions[data.emoji]) {
            newReactions[data.emoji] = [];
          }
          if (!newReactions[data.emoji].includes(data.userId)) {
            newReactions[data.emoji].push(data.userId);
          }
          return { ...msg, reactions: newReactions };
        }
        return msg;
      }));
    };

    // Listen for reaction removal
    const handleReactionRemoved = (data) => {
      setMessages(prev => prev.map(msg => {
        if (msg._id === data.messageId && msg.reactions[data.emoji]) {
          const newReactions = { ...msg.reactions };
          const reactors = newReactions[data.emoji].filter(id => id !== data.userId);
          if (reactors.length === 0) {
            delete newReactions[data.emoji];
          } else {
            newReactions[data.emoji] = reactors;
          }
          return { ...msg, reactions: newReactions };
        }
        return msg;
      }));
    };

    // Listen for user status changes
    const handleUserStatusChanged = (data) => {
      console.log('User status changed:', data);
      setUsers(prev => prev.map(u => {
        if (u._id === data.userId) {
          return {
            ...u,
            status: data.status,
            lastSeen: new Date().toISOString()
          };
        }
        return u;
      }));
    };

    // Listen for message status updates
    const handleMessageStatus = (data) => {
      console.log('Message status update:', data);
      setMessages(prev => prev.map(msg => {
        if (msg._id === data.messageId) {
          return { ...msg, status: data.status };
        }
        return msg;
      }));
    };

    // Listen for new users joining
    const handleUserJoined = (data) => {
      console.log('User joined:', data);
      setUsers(prev => {
        // Check if user already exists
        const userExists = prev.find(u => u._id === data.user._id);
        if (userExists) {
          return prev.map(u =>
            u._id === data.user._id
              ? { ...u, status: 'online', lastSeen: new Date().toISOString() }
              : u
          );
        } else {
          return [...prev, { ...data.user, status: 'online' }];
        }
      });
    };

    // Listen for users leaving
    const handleUserLeft = (data) => {
      console.log('User left:', data);
      setUsers(prev => prev.map(u => {
        if (u._id === data.userId) {
          return {
            ...u,
            status: 'offline',
            lastSeen: new Date().toISOString()
          };
        }
        return u;
      }));
    };

    // Add all event listeners
    socket.on('receive-message', handleNewMessage);
    socket.on('user-typing', handleTyping);
    socket.on('message-reacted', handleMessageReacted);
    socket.on('reaction-removed', handleReactionRemoved);
    socket.on('user-status-changed', handleUserStatusChanged);
    socket.on('message-status', handleMessageStatus);
    socket.on('user-joined', handleUserJoined);
    socket.on('user-left', handleUserLeft);

    // Cleanup function
    return () => {
      console.log('Cleaning up socket listeners');
      socket.off('receive-message', handleNewMessage);
      socket.off('user-typing', handleTyping);
      socket.off('message-reacted', handleMessageReacted);
      socket.off('reaction-removed', handleReactionRemoved);
      socket.off('user-status-changed', handleUserStatusChanged);
      socket.off('message-status', handleMessageStatus);
      socket.off('user-joined', handleUserJoined);
      socket.off('user-left', handleUserLeft);
      socketInitializedRef.current = false;
      seenMessagesSentRef.current.clear();
    };
  }, [socket, isConnected, activeRoom, user?._id, markMessagesAsSeen, scrollToBottom]);

  // Effect for room changes
  useEffect(() => {
    if (!socket || !isConnected) return;

    console.log('Room changed to:', activeRoom);

    // Clear messages and typing indicators for new room
    setMessages([]);
    setTypingUsers([]);
    setLoadingMessages(true);
    seenMessagesSentRef.current.clear();

    // Join new room
    socket.emit('join-room', activeRoom);

    // Load messages for new room
    loadMessages(activeRoom);
  }, [activeRoom, socket, isConnected, loadMessages]);

  // Effect for initial animations
  useEffect(() => {
    const tl = gsap.timeline();
    tl.fromTo('.sidebar',
      { x: -300, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.8, ease: 'power2.out' }
    )
      .fromTo('.chat-main',
        { opacity: 0 },
        { opacity: 1, duration: 0.6 },
        '-=0.4'
      );

    return () => {
      tl.kill();
    };
  }, []);

  // Periodically check for unseen messages
  useEffect(() => {
    const interval = setInterval(() => {
      if (messages.length > 0) {
        markMessagesAsSeen(messages);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [messages, markMessagesAsSeen]);

  const handleTyping = () => {
    if (socket && isConnected) {
      socket.emit('typing', {
        roomId: activeRoom,
        userId: user._id,
        username: user.username,
        isTyping: true
      });

      // Clear previous timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Set timeout to stop typing indicator
      typingTimeoutRef.current = setTimeout(() => {
        if (socket) {
          socket.emit('typing', {
            roomId: activeRoom,
            userId: user._id,
            username: user.username,
            isTyping: false
          });
        }
      }, 1000);
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    const messageContent = newMessage.trim();

    // Send via API
    try {
      const response = await messagesApi.sendMessage(activeRoom, messageContent);

      // Update local state with the message from API
      if (response.data.success) {
        setMessages(prev => [...prev, response.data.message]);
        // Scroll to bottom after sending message
        setTimeout(() => {
          scrollToBottom();
        }, 50);
      }
    } catch (error) {
      console.error('Error sending message via API:', error);
    }

    // Also send via socket for real-time
    if (socket && isConnected) {
      socket.emit('send-message', {
        roomId: activeRoom,
        senderId: user._id,
        content: messageContent
      });
    }

    // Clear input
    setNewMessage('');
    setShowEmojiPicker(false);

    // Clear typing indicator
    if (socket && isConnected) {
      socket.emit('typing', {
        roomId: activeRoom,
        userId: user._id,
        username: user.username,
        isTyping: false
      });
    }
  };

  const handleReact = (messageId, emoji) => {
    if (socket && isConnected) {
      socket.emit('react-to-message', {
        messageId,
        emoji,
        userId: user._id,
        roomId: activeRoom
      });
    }

    // Also update via API
    messagesApi.addReaction(messageId, emoji, user._id).catch(error => {
      console.error('Error adding reaction via API:', error);
    });
  };

  const handleRemoveReaction = (messageId, emoji) => {
    if (socket && isConnected) {
      socket.emit('remove-reaction', {
        messageId,
        emoji,
        userId: user._id,
        roomId: activeRoom
      });
    }

    // Also update via API
    messagesApi.removeReaction(messageId, emoji, user._id).catch(error => {
      console.error('Error removing reaction via API:', error);
    });
  };

  const handleEmojiClick = (emojiData) => {
    setNewMessage(prev => prev + emojiData.emoji);
    gsap.fromTo('.emoji-btn',
      { scale: 1.1, rotation: -5 },
      { scale: 1, rotation: 0, duration: 0.3, ease: 'back.out(1.7)' }
    );
  };

  const handleRoomChange = (roomId) => {
    setActiveRoom(roomId);
  };

  const rooms = [
    { id: 'general', name: 'General', icon: '💬', description: 'General discussions' },
    { id: 'vip', name: 'VIP Lounge', icon: '💎', description: 'Exclusive VIP chat' },
    { id: 'developers', name: 'Developers', icon: '👨‍💻', description: 'Tech talk' },
  ];

  if (!user) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading VIP Chat...</p>
      </div>
    );
  }

  return (
    <div className="chat-container">
      {/* Sidebar */}
      <aside className="sidebar glass-effect">
        <div className="sidebar-header">
          <div className="app-brand">
            <div className="brand-logo">💎</div>
            <h1 className="text-gradient">VIP Chat</h1>
          </div>
          <div className="connection-status">
            <div className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`}></div>
            <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
        </div>

        <div className="rooms-section">
          <h3>Chat Rooms</h3>
          <div className="rooms-list">
            {rooms.map(room => (
              <div
                key={room.id}
                className={`room-item ${activeRoom === room.id ? 'active' : ''}`}
                onClick={() => handleRoomChange(room.id)}
              >
                <span className="room-icon">{room.icon}</span>
                <div className="room-info">
                  <span className="room-name">{room.name}</span>
                  <br />
                  <span className="room-description">{room.description}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="users-section">
          <div className="section-header">
            <h3>Online Users</h3>
            <span className="online-count">
              {users.filter(u => u.status === 'online').length}
            </span>
          </div>
          {loadingUsers ? (
            <div className="loading-users">
              <div className="loading-dots">
                <div className="dot"></div>
                <div className="dot"></div>
                <div className="dot"></div>
              </div>
            </div>
          ) : (
            <div className="users-list">
              {users
                .sort((a, b) => {
                  // Online users first, then alphabetically
                  if (a.status === 'online' && b.status !== 'online') return -1;
                  if (a.status !== 'online' && b.status === 'online') return 1;
                  return a.username.localeCompare(b.username);
                })
                .map(userItem => (
                  <UserItem
                    key={userItem._id}
                    user={userItem}
                    isCurrentUser={userItem._id === user._id}
                  />
                ))}
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          <UserItem user={user} isCurrentUser={true} />
          <button onClick={logout} className="logout-btn">
            Logout
          </button>
        </div>
      </aside>

      {/* Main Chat */}
      <main className="chat-main">
        <header className="chat-header glass-effect">
          <div className="room-info">
            <h2 className="room-name text-gradient">
              {rooms.find(r => r.id === activeRoom)?.name}
            </h2>
            <div className="room-status">
              <span className="online-count">
                {users.filter(u => u.status === 'online').length} online
              </span>
              {typingUsers.length > 0 && (
                <span className="typing-indicator">
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </span>
              )}
            </div>
          </div>
        </header>

        <div
          className="messages-container"
          ref={messagesContainerRef}
        >
          {loadingMessages ? (
            <div className="loading-messages">
              <div className="loading-spinner small"></div>
              <p>Loading messages...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">💬</div>
              <h3>No messages yet</h3>
              <p>Be the first to say hello in {rooms.find(r => r.id === activeRoom)?.name}!</p>
            </div>
          ) : (
            <>
              {messages.map(msg => (
                <Message
                  key={msg._id}
                  message={msg}
                  isOwn={msg.senderId?._id === user._id}
                  onReact={handleReact}
                  onRemoveReaction={handleRemoveReaction}
                  currentUserId={user._id}
                />
              ))}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        <form onSubmit={sendMessage} className="message-input-container">
          <div className="input-wrapper">
            <button
              type="button"
              className="emoji-btn"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            >
              😊
            </button>

            <input
              type="text"
              value={newMessage}
              onChange={(e) => {
                setNewMessage(e.target.value);
                handleTyping();
              }}
              onFocus={() => handleTyping()}
              placeholder={`Message ${rooms.find(r => r.id === activeRoom)?.name}...`}
              className="message-input"
            />

            <button
              type="submit"
              className="send-btn"
              disabled={!newMessage.trim()}
            >
              Send
            </button>
          </div>

          {showEmojiPicker && (
            <div className="emoji-picker-wrapper">
              <EmojiPicker
                onEmojiClick={handleEmojiClick}
                theme="dark"
                width={350}
                height={400}
                previewConfig={{ showPreview: false }}
                searchDisabled={false}
              />
            </div>
          )}
        </form>
      </main>
    </div>
  );
};

export default Chat;