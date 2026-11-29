import { useState, useEffect, useCallback } from "react";
import { io } from "socket.io-client";
import { Message } from "../components/chat/types";
import api from "../utils/api";
import { storage } from "../utils/storage";
import { useAuth } from "./useAuth";

export const useChat = (receiverId: string) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);

  // Fetch existing messages
  useEffect(() => {
    setIsConnecting(true);
    let active = true;
    setMessages([]);
    setError(null);
    const fetchMessages = async () => {
      try {
        const response = await api.get(`/chat/messages/${receiverId}`);
        if (active) setMessages(response.data);
      } catch {
        if (active) setError("Failed to load messages");
      }
    };
    fetchMessages();
    return () => { active = false; };
  }, [receiverId]);

  useEffect(() => {
    const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
    const newSocket = io(new URL(apiUrl).origin, {
      auth: { token: storage.getToken() },
      withCredentials: true,
    });

    newSocket.on("connect", () => {
      setIsConnecting(false);
      setError(null);
    });

    newSocket.on("connect_error", () => {
      setError("Failed to connect to chat server");
      setIsConnecting(false);
    });

    newSocket.on("receive_message", (message: Message) => {
      if (!user?.id || !receiverId || !((message.sender === user.id && message.receiver === receiverId) || (message.sender === receiverId && message.receiver === user.id))) return;
      const incomingForOpenConversation = message.sender === receiverId && message.receiver === user.id;
      setMessages((prev) => {
        const exists = prev.some((msg) => msg.id === message.id);
        const incoming = incomingForOpenConversation ? { ...message, read: true } : message;
        return exists ? prev.map((msg) => msg.id === message.id ? { ...msg, ...incoming } : msg) : [...prev, incoming];
      });
      if (incomingForOpenConversation) {
        void api.post(`/chat/mark-read/${receiverId}`).catch(() => setError("Could not update message read status"));
      }
    });

    return () => {
      newSocket.close();
    };
  }, [receiverId, user?.id]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return;

      try {
        // Send message to server
        const response = await api.post("/chat/messages", {
          receiverId,
          content,
        });

        // Add message to local state if it doesn't already exist
        setMessages((prev) => {
          if (prev.find((msg) => msg.id === response.data.id)) {
            return prev;
          }
          return [...prev, response.data];
        });
      } catch {
        setError("Failed to send message");
      }
    },
    [receiverId]
  );

  return {
    messages,
    error,
    isConnecting,
    sendMessage,
  };
};
