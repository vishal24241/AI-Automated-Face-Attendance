export interface Message {
  id: string;
  content: string;
  sender: string;
  receiver: string;
  timestamp: string;
  read?: boolean;
}

export interface ChatState {
  messages: Message[];
  isLoading: boolean;
  error: string | null;
}
