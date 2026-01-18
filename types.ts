export interface UserProfile {
  targetScore: string;
  currentLevel: string;
  dailyTime: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  isError?: boolean;
  mockTestData?: MockTestStructure; // Optional payload if the response contains a generated test
  image?: string; // Base64 data string for the image
  mimeType?: string;
}

export interface MockTestQuestion {
  id: number;
  section: string; // 'A', 'B', 'C', 'D', 'E', 'F'
  questionText: string;
  options?: string[]; // For multiple choice A, B, C, D
  correctAnswer: string;
  explanation: string;
  skillType?: string; // e.g., "Word Form", "Reading Comprehension"
  context?: string; // For reading passages or shared contexts
}

export interface MockTestStructure {
  title: string;
  questions: MockTestQuestion[];
}

export type GeminiResponse = {
  text: string;
  mockTestData?: MockTestStructure;
};