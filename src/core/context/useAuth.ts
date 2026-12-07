import { useContext } from 'react';
import { AuthContext } from './authContextValue';

export type { AuthCallbackResult, AuthContextType, UserProfile } from './authContextValue';

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
