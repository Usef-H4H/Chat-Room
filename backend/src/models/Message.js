const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  roomId: { type: String, required: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  status: { type: String, enum: ['sent', 'delivered', 'seen'], default: 'sent' },
  reactions: { 
    type: Map,
    of: [mongoose.Schema.Types.ObjectId],
    default: new Map()
  },
  isEdited: { type: Boolean, default: false }
});

module.exports = mongoose.model('Message', messageSchema);