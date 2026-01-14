const express = require('express');
const router = express.Router();
const messagesController = require('../controllers/messages');

// Get messages for a room
router.get('/room/:roomId', messagesController.getRoomMessages);

// Send a new message
router.post('/send', messagesController.sendMessage);

// Update message status
router.patch('/:messageId/status', messagesController.updateMessageStatus);

// Add reaction to message
router.post('/:messageId/reaction', messagesController.addReaction);

// Remove reaction from message
router.delete('/:messageId/reaction', messagesController.removeReaction);

// Get all users
router.get('/users', messagesController.getAllUsers);

module.exports = router;