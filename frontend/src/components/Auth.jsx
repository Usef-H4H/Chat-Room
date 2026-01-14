import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import gsap from 'gsap';
import '../styles/auth.css';

const Auth = ({ mode = 'login' }) => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login, register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    gsap.fromTo('.auth-container',
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out' }
    );
    gsap.fromTo('.auth-card',
      { scale: 0.95 },
      { scale: 1, duration: 0.6, ease: 'back.out(1.7)', delay: 0.2 }
    );
  }, []);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'register') {
        if (formData.password !== formData.confirmPassword) {
          throw new Error('Passwords do not match');
        }
        await register(formData.username, formData.email, formData.password);
      } else {
        await login(formData.email, formData.password);
      }

      gsap.to('.auth-card', {
        y: -20,
        opacity: 0,
        duration: 0.5,
        onComplete: () => navigate('/chat')
      });
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'An error occurred');
      gsap.fromTo('.auth-card',
        { x: 0 },
        { 
          x: [0, 10, -10, 10, -10, 0],
          duration: 0.5,
          ease: 'power1.inOut'
        }
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-background">
        <div className="gradient-circle circle-1"></div>
        <div className="gradient-circle circle-2"></div>
        <div className="gradient-circle circle-3"></div>
      </div>
      
      <div className="auth-container">
        <div className="auth-card glass-effect shadow-vip">
          <div className="auth-header">
            <h1 className="text-gradient">
              {mode === 'login' ? 'Welcome Back' : 'Join VIP Chat'}
            </h1>
            <p className="auth-subtitle">
              {mode === 'login' ? 'Sign in to your account' : 'Create your exclusive account'}
            </p>
          </div>

          {error && (
            <div className="auth-error">
              <span>⚠️</span> {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'register' && (
              <div className="form-group">
                <label htmlFor="username">Username</label>
                <input
                  type="text"
                  id="username"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  placeholder="Choose a username"
                  required
                  className="vip-input"
                />
              </div>
            )}

            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
                className="vip-input"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                required
                className="vip-input"
              />
            </div>

            {mode === 'register' && (
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  type="password"
                  id="confirmPassword"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  placeholder="Confirm your password"
                  required
                  className="vip-input"
                />
              </div>
            )}

            <button 
              type="submit" 
              disabled={loading}
              className="vip-button primary-button"
            >
              {loading ? 'Please wait...' : (mode === 'login' ? 'Sign In' : 'Create Account')}
            </button>
          </form>

          <div className="auth-footer">
            <p>
              {mode === 'login' ? "Don't have an account?" : "Already have an account?"}
              <Link to={mode === 'login' ? '/register' : '/login'} className="auth-link">
                {mode === 'login' ? ' Create one now' : ' Sign in here'}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;