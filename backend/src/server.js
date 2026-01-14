const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const authRoutes = require('./controllers/auth');
const messageRoutes = require('./routes/messages');
const Message = require('./models/Message');
const User = require('./models/User');

const app = express();
const server = http.createServer(app);

// Configure CORS for Socket.IO
const io = socketIO(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Enable CORS for Express
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true
}));

app.use(express.json());

// Test endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'VIP Chat Backend is running',
    timestamp: new Date().toISOString()
  });
});

// Connect to MongoDB
mongoose.connect('mongodb://localhost:27017/vipchat').then(() => {
  console.log('MongoDB Connected Successfully');
}).catch(err => {
  console.error('MongoDB Connection Error:', err);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/messages', messageRoutes);

// Store connected users
const connectedUsers = new Map();

// Socket.IO Real-time Communication
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  const userId = socket.handshake.auth.userId;
  const username = socket.handshake.auth.username;

  if (userId) {
    // Store user connection
    connectedUsers.set(userId, { socketId: socket.id, username });

    // Update user status to online
    User.findByIdAndUpdate(userId, {
      status: 'online',
      lastSeen: new Date()
    }).then(user => {
      if (user) {
        // Notify all connected clients about user coming online
        socket.broadcast.emit('user-joined', {
          user: {
            _id: user._id,
            username: user.username,
            avatar: user.avatar,
            status: 'online'
          }
        });

        // Also emit status change for existing rooms
        socket.broadcast.emit('user-status-changed', {
          userId: user._id,
          status: 'online'
        });
      }
    });
  }

  // Join a room
  socket.on('join-room', async (roomId) => {
    socket.join(roomId);
    console.log(`User ${userId || 'unknown'} joined room ${roomId}`);

    // Load previous messages and mark as seen
    if (userId) {
      const messages = await Message.find({
        roomId,
        status: { $in: ['sent', 'delivered'] },
        senderId: { $ne: userId }
      });

      // Mark messages as seen
      await Message.updateMany(
        {
          roomId,
          status: { $in: ['sent', 'delivered'] },
          senderId: { $ne: userId }
        },
        { $set: { status: 'seen' } }
      );

      // Notify senders that their messages were seen
      messages.forEach(message => {
        const senderSocket = connectedUsers.get(message.senderId.toString());
        if (senderSocket) {
          io.to(senderSocket.socketId).emit('message-status', {
            messageId: message._id,
            status: 'seen'
          });
        }
      });
    }
  });

  // Send a message
  socket.on('send-message', async (data) => {
    try {
      const message = new Message({
        roomId: data.roomId,
        senderId: data.senderId,
        content: data.content,
        status: 'sent',
        reactions: new Map()
      });

      await message.save();

      // Populate sender info
      const populatedMessage = await Message.findById(message._id)
        .populate('senderId', 'username avatar');

      // Emit to everyone in the room
      io.to(data.roomId).emit('receive-message', populatedMessage);

      // Update status to delivered for sender
      socket.emit('message-status', {
        messageId: message._id,
        status: 'delivered'
      });

      // Update status to delivered for others in the room
      socket.to(data.roomId).emit('message-status', {
        messageId: message._id,
        status: 'delivered'
      });
    } catch (error) {
      console.error('Error saving message:', error);
    }
  });

  // Mark message as seen
  socket.on('message-seen', async (data) => {
    try {
      const message = await Message.findById(data.messageId);

      if (message && message.senderId.toString() !== data.userId) {
        // Update message status
        message.status = 'seen';
        await message.save();

        // Notify the sender that their message was seen
        const senderSocket = connectedUsers.get(message.senderId.toString());
        if (senderSocket) {
          io.to(senderSocket.socketId).emit('message-status', {
            messageId: message._id,
            status: 'seen'
          });
        }

        // Notify everyone in the room about the status update
        io.to(data.roomId).emit('message-status', {
          messageId: message._id,
          status: 'seen'
        });
      }
    } catch (error) {
      console.error('Error marking message as seen:', error);
    }
  });

  // Typing indicator
  socket.on('typing', (data) => {
    socket.to(data.roomId).emit('user-typing', {
      userId: data.userId,
      username: data.username,
      isTyping: data.isTyping
    });
  });

  // Message reaction
  socket.on('react-to-message', async (data) => {
    try {
      const message = await Message.findById(data.messageId);

      // Prevent self-reactions
      if (message && message.senderId.toString() !== data.userId) {
        if (!message.reactions.get(data.emoji)) {
          message.reactions.set(data.emoji, []);
        }
        const reactors = message.reactions.get(data.emoji);
        if (!reactors.includes(data.userId)) {
          reactors.push(data.userId);
          message.markModified('reactions');
          await message.save();

          io.to(data.roomId).emit('message-reacted', {
            messageId: data.messageId,
            emoji: data.emoji,
            reactors: reactors.length,
            userId: data.userId
          });
        }
      }
    } catch (error) {
      console.error('Error reacting to message:', error);
    }
  });

  // Remove reaction
  socket.on('remove-reaction', async (data) => {
    try {
      const message = await Message.findById(data.messageId);

      // Prevent self-reaction removal (though they shouldn't have self-reactions)
      if (message && message.senderId.toString() !== data.userId) {
        if (message.reactions.get(data.emoji)) {
          const reactors = message.reactions.get(data.emoji);
          const index = reactors.indexOf(data.userId);
          if (index > -1) {
            reactors.splice(index, 1);
            if (reactors.length === 0) {
              message.reactions.delete(data.emoji);
            }
            message.markModified('reactions');
            await message.save();

            io.to(data.roomId).emit('reaction-removed', {
              messageId: data.messageId,
              emoji: data.emoji,
              reactors: reactors.length,
              userId: data.userId
            });
          }
        }
      }
    } catch (error) {
      console.error('Error removing reaction:', error);
    }
  });

  // User disconnected
  socket.on('disconnect', async () => {
    console.log('User disconnected:', socket.id);

    // Find and remove user from connected users
    let disconnectedUserId = null;
    for (const [userId, userData] of connectedUsers.entries()) {
      if (userData.socketId === socket.id) {
        disconnectedUserId = userId;
        connectedUsers.delete(userId);
        break;
      }
    }

    if (disconnectedUserId) {
      // Update user status to offline
      await User.findByIdAndUpdate(disconnectedUserId, {
        status: 'offline',
        lastSeen: new Date()
      });

      // Notify all connected clients about user going offline
      io.emit('user-left', {
        userId: disconnectedUserId
      });

      // Also emit status change
      io.emit('user-status-changed', {
        userId: disconnectedUserId,
        status: 'offline'
      });
    }
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Backend URL: http://localhost:${PORT}`);
  console.log(`MongoDB: mongodb://localhost:27017/vipchat`);
});