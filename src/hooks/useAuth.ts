import { useCallback } from "react";
import { useAuthStore } from "../stores/authStore";
import { LoginFormData } from "../types/auth";
import { authService } from "../services/authService";
import { storage } from "../utils/storage";

export const useAuth = () => {
  const { isAuthenticated, userRole, user, token, setAuth, clearAuth } =
    useAuthStore();

  const login = useCallback(
    async (credentials: LoginFormData, role: "student" | "teacher") => {
      try {
        // Clear any existing auth state before attempting login
        clearAuth();
        storage.removeToken();

        const response = await authService.login(role, credentials);

        setAuth({
          isAuthenticated: true,
          userRole: role,
          user: response.user,
          token: response.token,
        });

        // Store token in localStorage
        storage.setToken(response.token);

        // navigate(`/${role}/dashboard`);
        return response;
      } catch (error) {
        clearAuth();
        storage.removeToken();
        throw error;
      }
    },
    [setAuth, clearAuth]
  );

  const logout = useCallback(() => {
    storage.removeToken();
    clearAuth();
    window.location.replace("/");
  }, [clearAuth]);

  const checkAuth = useCallback(async () => {
    const token = storage.getToken();

    if (!token) {
      clearAuth();
      return false;
    }

    try {
      // Verify token validity with backend
      const verifiedUser = await authService.verifyToken(token);
      if (!verifiedUser?.id || !verifiedUser?.role) {
        throw new Error("Invalid token response");
      }
      setAuth({
        isAuthenticated: true,
        userRole: verifiedUser.role,
        user: { id: verifiedUser.id, name: verifiedUser.name || "" },
        token,
      });
      return true;
    } catch {
      storage.removeToken();
      clearAuth();
      return false;
    }
  }, [clearAuth, setAuth]);

  return {
    isAuthenticated,
    userRole,
    user,
    token,
    login,
    logout,
    checkAuth,
  };
};
