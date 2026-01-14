const Message = require('../models/Message');
const User = require('../models/User');

// Get messages for a room
exports.getRoomMessages = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { limit = 50, skip = 0 } = req.query;

    const messages = await Message.find({ roomId })
      .populate('senderId', 'username avatar')
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    // Mark messages as seen for the current user
    const userId = req.userId;
    if (userId) {
      await Message.updateMany(
        { 
          roomId, 
          status: { $in: ['sent', 'delivered'] },
          senderId: { $ne: userId }
        },
        { $set: { status: 'seen' } }
      );
    }

    res.json({ success: true, messages: messages.reverse() });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch messages' });
  }
};

// Send a new message
exports.sendMessage = async (req, res) => {
  try {
    const { roomId, content } = req.body;
    const senderId = req.userId;

    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'Message content is required' });
    }

    const message = new Message({
      roomId,
      senderId,
      content: content.trim(),
      status: 'sent',
      reactions: new Map()
    });

    await message.save();

    // Populate sender info
    const populatedMessage = await Message.findById(message._id)
      .populate('senderId', 'username avatar');

    res.status(201).json({ 
      success: true, 
      message: populatedMessage 
    });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ success: false, error: 'Failed to send message' });
  }
};

// Update message status
exports.updateMessageStatus = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { status } = req.body;

    const validStatuses = ['sent', 'delivered', 'seen'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid status' });
    }

    const message = await Message.findByIdAndUpdate(
      messageId,
      { status },
      { new: true }
    ).populate('senderId', 'username avatar');

    if (!message) {
      return res.status(404).json({ success: false, error: 'Message not found' });
    }

    res.json({ success: true, message });
  } catch (error) {
    console.error('Error updating message status:', error);
    res.status(500).json({ success: false, error: 'Failed to update message status' });
  }
};

// Add reaction to message
exports.addReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji, userId } = req.body;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, error: 'Message not found' });
    }

    if (!message.reactions.get(emoji)) {
      message.reactions.set(emoji, []);
    }

    const reactors = message.reactions.get(emoji);
    if (!reactors.includes(userId)) {
      reactors.push(userId);
      message.markModified('reactions');
      await message.save();
    }

    res.json({ 
      success: true, 
      message: {
        _id: message._id,
        reactions: Object.fromEntries(message.reactions)
      }
    });
  } catch (error) {
    console.error('Error adding reaction:', error);
    res.status(500).json({ success: false, error: 'Failed to add reaction' });
  }
};

// Remove reaction from message
exports.removeReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji, userId } = req.body;

    const message = await Message.findById(messageId);
    if (!message) {
      return res.status(404).json({ success: false, error: 'Message not found' });
    }

    if (message.reactions.get(emoji)) {
      const reactors = message.reactions.get(emoji);
      const index = reactors.indexOf(userId);
      if (index > -1) {
        reactors.splice(index, 1);
        if (reactors.length === 0) {
          message.reactions.delete(emoji);
        }
        message.markModified('reactions');
        await message.save();
      }
    }

    res.json({ 
      success: true, 
      message: {
        _id: message._id,
        reactions: Object.fromEntries(message.reactions)
      }
    });
  } catch (error) {
    console.error('Error removing reaction:', error);
    res.status(500).json({ success: false, error: 'Failed to remove reaction' });
  }
};

// Get all users
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find({})
      .select('username avatar status lastSeen')
      .sort({ status: -1, username: 1 });

    res.json({ success: true, users });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch users' });
  }
};