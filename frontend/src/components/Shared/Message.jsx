import React, { useState } from 'react';
import { format, formatDistanceToNow } from 'date-fns';
import gsap from 'gsap';

const Message = ({ message, isOwn, onReact, onRemoveReaction, currentUserId }) => {
  const [showReactions, setShowReactions] = useState(false);

  const getStatusIcon = () => {
    switch (message.status) {
      case 'sent': return '✓';
      case 'delivered': return '✓✓';
      case 'seen': return '✓✓';
      default: return '';
    }
  };

  const handleReaction = (emoji) => {
    if (isOwn) return;

    const hasReacted = message.reactions && message.reactions[emoji]?.includes(currentUserId);

    if (hasReacted && onRemoveReaction) {
      onRemoveReaction(message._id, emoji);
    } else {
      onReact(message._id, emoji);
    }

    setShowReactions(false);

    gsap.fromTo(`.reaction-${message._id}-${emoji}`,
      { scale: 0, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(1.7)' }
    );
  };

  const quickReactions = ['👍', '❤️', '😂', '😮', '😢', '🎉'];

  const formatTime = (timestamp) => {
    try {
      return format(new Date(timestamp), 'HH:mm');
    } catch (error) {
      return '--:--';
    }
  };

  const getFullTime = (timestamp) => {
    try {
      const date = new Date(timestamp);
      return format(date, 'PPpp');
    } catch (error) {
      return 'Unknown time';
    }
  };

  const getTimeAgo = (timestamp) => {
    try {
      return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
    } catch (error) {
      return '';
    }
  };

  return (
    <div className={`message ${isOwn ? 'own' : ''} ${message.status === 'seen' ? 'seen' : ''}`} id={`msg-${message._id}`}>
      {!isOwn && message.senderId && (
        <div className="message-sender">
          <img src={message.senderId.avatar} alt={message.senderId.username} />
          <span>{message.senderId.username}</span>
          <span className="message-time-ago">{getTimeAgo(message.timestamp)}</span>
        </div>
      )}

      <div className="message-content">
        <div className="message-bubble">
          {message.content}
          {message.isEdited && <span className="edited"> (edited)</span>}
        </div>

        {message.reactions && Object.keys(message.reactions).length > 0 && (
          <div className="message-reactions">
            {Object.entries(message.reactions).map(([emoji, reactors]) => {
              const hasReacted = reactors.includes(currentUserId);
              return (
                <div
                  key={emoji}
                  className={`reaction-item reaction-${message._id}-${emoji} ${hasReacted ? 'reacted' : ''}`}
                  onClick={() => handleReaction(emoji)}
                  title={`${reactors.length} ${reactors.length === 1 ? 'reaction' : 'reactions'}`}
                >
                  <span className="reaction-emoji">{emoji}</span>
                  <span className="reaction-count">{reactors.length}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="message-meta">
          <span
            className="message-time"
            data-full-time={getFullTime(message.timestamp)}
            title={getFullTime(message.timestamp)}
          >
            {formatTime(message.timestamp)}
          </span>
          {isOwn && message.status && (
            <span className={`message-status ${message.status}`}>
              {getStatusIcon()}
            </span>
          )}
        </div>
      </div>

      {!isOwn && (
        <div className="message-actions">
          <button
            className="action-btn"
            onClick={() => setShowReactions(!showReactions)}
            title="React to message"
          >
            😊
          </button>

          {showReactions && (
            <div className="reaction-picker">
              {quickReactions.map(emoji => {
                const hasReacted = message.reactions && message.reactions[emoji]?.includes(currentUserId);
                return (
                  <button
                    key={emoji}
                    className={`reaction-option ${hasReacted ? 'reacted' : ''}`}
                    onClick={() => handleReaction(emoji)}
                    title={hasReacted ? `Remove ${emoji} reaction` : `Add ${emoji} reaction`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Message;