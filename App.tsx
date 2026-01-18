import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  User, 
  Bot, 
  BookOpen, 
  Target, 
  CheckCircle,
  Paperclip,
  Trash2,
  X,
  Image as ImageIcon
} from 'lucide-react';
import { geminiService } from './services/geminiService';
import { ChatMessage, UserProfile } from './types';
import MockTestRenderer from './components/MockTestRenderer';

const INITIAL_MESSAGE: ChatMessage = {
  id: 'init',
  role: 'model',
  text: "Hello! I am your Grade 12 English Teacher (GDPT 2018). I'm here to help you conquer the TN THPT exam.\n\nTo get started, please tell me:\n1. Your target score (e.g., 8.0)\n2. Your current level (e.g., Average, Good)\n3. Study time per day (e.g., 30 mins)\n\nOr type /mocktest to generate a full exam immediately.",
  timestamp: Date.now()
};

// --- Helper Functions for Markdown Rendering ---

const parseInlineFormatting = (text: string) => {
  // Handle **bold**
  return text.split('**').map((part, i) => {
    if (i % 2 === 1) {
      return <strong key={i} className="font-bold text-indigo-800 bg-indigo-50 px-1 rounded">{part}</strong>;
    }
    // Handle *italic* inside non-bold parts
    return part.split('*').map((subPart, j) => {
      if (j % 2 === 1) {
        return <em key={`${i}-${j}`} className="italic text-slate-600">{subPart}</em>;
      }
      return subPart;
    });
  });
};

const renderTable = (rows: string[], key: string | number) => {
  if (rows.length < 2) return null; // Need at least header and separator

  // Header is first row
  const headerRow = rows[0];
  // Separator is usually second row
  const separatorIndex = rows.findIndex(r => r.trim().includes('---'));
  
  // If no separator found, it might not be a valid table, but try best effort
  const bodyStart = separatorIndex !== -1 ? separatorIndex + 1 : 1;
  const bodyRows = rows.filter((_, i) => i !== separatorIndex && i !== 0);

  const splitCells = (row: string) => {
    // Remove leading/trailing pipes if they exist for cleaner split
    let clean = row.trim();
    if (clean.startsWith('|')) clean = clean.substring(1);
    if (clean.endsWith('|')) clean = clean.substring(0, clean.length - 1);
    
    return clean.split('|').map(c => c.trim());
  };

  const headers = splitCells(headerRow);

  return (
    <div key={key} className="my-4 w-full overflow-x-auto rounded-xl border border-indigo-100 shadow-sm bg-white">
      <table className="w-full text-sm text-left border-collapse min-w-[400px]">
        <thead>
          <tr className="bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-900 border-b border-indigo-100">
            {headers.map((h, i) => (
              <th key={i} className="px-4 py-3 font-semibold whitespace-nowrap">
                {parseInlineFormatting(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {bodyRows.map((r, i) => {
            const cells = splitCells(r);
            return (
              <tr key={i} className="hover:bg-slate-50 transition-colors even:bg-slate-50/30">
                {cells.map((c, j) => (
                  <td key={j} className="px-4 py-3 text-slate-700 align-top leading-relaxed">
                    {parseInlineFormatting(c)}
                  </td>
                ))}
                {/* Fill missing cells if row is short */}
                {Array.from({ length: Math.max(0, headers.length - cells.length) }).map((_, k) => (
                   <td key={`empty-${k}`} className="px-4 py-3"></td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const renderFormattedText = (text: string) => {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  
  let inTable = false;
  let tableRows: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Heuristic: Line starts with | and either ends with | or has multiple |
    const looksLikeTableRow = trimmed.startsWith('|') && (trimmed.endsWith('|') || trimmed.split('|').length > 2);

    if (looksLikeTableRow) {
      // If not in table, check lookahead for separator to confirm
      if (!inTable) {
        const nextLine = lines[i + 1]?.trim();
        const isHeader = nextLine && nextLine.startsWith('|') && nextLine.includes('---');
        
        if (isHeader) {
          inTable = true;
          tableRows.push(line);
          continue;
        }
      } else {
        tableRows.push(line);
        continue;
      }
    }

    // If we were in table but loop didn't continue, table ended
    if (inTable) {
      nodes.push(renderTable(tableRows, `tbl-${i}`));
      tableRows = [];
      inTable = false;
    }

    // Check for headers (lines starting with #)
    const headerMatch = trimmed.match(/^(#{1,6})\s+(.*)/);
    if (headerMatch) {
      const content = headerMatch[2];
      // Dynamic size based on header level
      const level = headerMatch[1].length;
      const sizeClass = level === 1 ? 'text-lg' : 'text-base';
      
      nodes.push(
        <div key={`header-${i}`} className={`font-bold text-indigo-900 mt-4 mb-2 ${sizeClass}`}>
          {parseInlineFormatting(content)}
        </div>
      );
      continue;
    }

    // Check for bullet points (lines starting with * or - followed by space)
    const bulletMatch = trimmed.match(/^[\*\-]\s+(.*)/);
    if (bulletMatch) {
       const content = bulletMatch[1];
       nodes.push(
        <div key={`list-${i}`} className="flex items-start gap-2 ml-4 mb-1">
           <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0"></div>
           <div className="text-slate-700">{parseInlineFormatting(content)}</div>
        </div>
       );
       continue;
    }

    // Render normal text
    // Only render <br> if it's not the last line
    nodes.push(
      <div key={`line-${i}`} className="min-h-[1.5em] break-words">
        {parseInlineFormatting(line)}
      </div>
    );
  }

  // Flush remaining table
  if (inTable && tableRows.length > 0) {
    nodes.push(renderTable(tableRows, `tbl-end`));
  }

  return nodes;
};

// --- End Helpers ---

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [selectedImage, setSelectedImage] = useState<{ data: string; mimeType: string } | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleClearChat = () => {
    if (window.confirm("Are you sure you want to clear the entire chat history?")) {
      setMessages([INITIAL_MESSAGE]);
      setSelectedImage(null);
      setInputText('');
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate type
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedImage({
        data: reader.result as string,
        mimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() && !selectedImage) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: inputText,
      timestamp: Date.now(),
      image: selectedImage?.data,
      mimeType: selectedImage?.mimeType
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    const imageToSend = selectedImage; // Store ref to send
    setSelectedImage(null); // Clear preview immediately
    setIsLoading(true);

    try {
      // Check for profile info in first few interactions
      if (!userProfile && messages.length < 5) {
         // Placeholder for future profile extraction
      }

      const response = await geminiService.sendMessage(userMsg.text, messages, imageToSend || undefined);
      
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: response.text,
        timestamp: Date.now(),
        mockTestData: response.mockTestData
      };

      setMessages(prev => [...prev, botMsg]);
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        text: "I apologize, but I encountered an error connecting to the service. Please try again.",
        timestamp: Date.now(),
        isError: true
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const renderMessageContent = (msg: ChatMessage) => {
    const content = [];

    // Render Image if present
    if (msg.image) {
      content.push(
        <div key="img" className="mb-3">
          <img 
            src={msg.image} 
            alt="User upload" 
            className="max-w-full rounded-lg border-2 border-white shadow-sm max-h-64 object-contain" 
          />
        </div>
      );
    }

    if (msg.mockTestData) {
      content.push(
        <div key="mocktest" className="w-full">
          <p className="mb-2 text-sm text-slate-600 font-medium">{msg.text}</p>
          <MockTestRenderer testData={msg.mockTestData} />
        </div>
      );
    } else {
      content.push(
        <div key="text" className="leading-relaxed text-sm md:text-base">
          {renderFormattedText(msg.text)}
        </div>
      );
    }

    return content;
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50 font-sans text-slate-800">
      {/* Header */}
      <header className="bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-800 px-4 py-3 flex items-center justify-between shadow-lg z-10 text-white">
        <div className="flex items-center space-x-3">
          <div className="bg-white/20 backdrop-blur-sm p-2 rounded-xl border border-white/30">
            <BookOpen size={24} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Grade 12 English Master</h1>
            <p className="text-xs text-blue-100 opacity-90 font-medium">TN THPT Preparation • GDPT 2018</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
           <div className="hidden md:flex items-center space-x-4 text-xs font-semibold text-blue-100/80">
             <div className="flex items-center gap-1"><Target size={14} /> Goal-Oriented</div>
             <div className="flex items-center gap-1"><CheckCircle size={14} /> Exam Blueprint</div>
           </div>
           
           <button 
            onClick={handleClearChat}
            className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/90 hover:text-white"
            title="Clear Chat History"
           >
             <Trash2 size={20} />
           </button>
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto p-4 space-y-6 scrollbar-hide bg-slate-50 relative">
        {/* Background decorative elements */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0 opacity-30">
           <div className="absolute top-10 left-10 w-64 h-64 bg-blue-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob"></div>
           <div className="absolute top-10 right-10 w-64 h-64 bg-purple-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob animation-delay-2000"></div>
           <div className="absolute -bottom-8 left-20 w-64 h-64 bg-pink-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob animation-delay-4000"></div>
        </div>

        <div className="relative z-1 space-y-6">
          {messages.map((msg) => (
            <div 
              key={msg.id} 
              className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`flex max-w-[95%] md:max-w-[85%] lg:max-w-[75%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'} items-start gap-3`}>
                
                {/* Avatar */}
                <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center shadow-md border-2 border-white ${
                  msg.role === 'user' 
                    ? 'bg-gradient-to-br from-slate-700 to-slate-900 text-white' 
                    : 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white'
                }`}>
                  {msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}
                </div>

                {/* Bubble */}
                <div className={`p-4 shadow-sm transition-all ${
                  msg.role === 'user' 
                    ? 'bg-slate-800 text-white rounded-2xl rounded-tr-none' 
                    : 'bg-white text-slate-800 border-l-4 border-indigo-500 rounded-2xl rounded-tl-none shadow-md'
                } ${msg.isError ? 'bg-red-50 border-red-400 text-red-800' : ''} overflow-hidden`}>
                  {renderMessageContent(msg)}
                </div>

              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start w-full relative z-1">
              <div className="flex items-center gap-3 ml-12">
                <div className="bg-white p-4 rounded-2xl rounded-tl-none shadow-md border border-indigo-100 flex items-center space-x-2">
                    <div className="w-2.5 h-2.5 bg-indigo-400 rounded-full animate-bounce"></div>
                    <div className="w-2.5 h-2.5 bg-purple-400 rounded-full animate-bounce delay-75"></div>
                    <div className="w-2.5 h-2.5 bg-pink-400 rounded-full animate-bounce delay-150"></div>
                </div>
                <span className="text-xs text-indigo-400 font-medium animate-pulse">Teacher is thinking...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </main>

      {/* Input Area */}
      <footer className="bg-white border-t border-slate-200 p-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] relative z-20">
        <div className="max-w-4xl mx-auto relative">
          {/* Quick Commands */}
          <div className="absolute -top-12 left-0 flex space-x-2 overflow-x-auto w-full pb-3 px-1 scrollbar-hide mask-linear-fade">
             {[
               { cmd: '/mocktest', label: 'Full Mock Test', color: 'bg-rose-100 text-rose-700 border-rose-200 hover:bg-rose-200' },
               { cmd: '/vocab environment', label: 'Vocab: Env', color: 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200' },
               { cmd: '/grammar passive', label: 'Grammar', color: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200' },
               { cmd: '/reading', label: 'Reading Skill', color: 'bg-sky-100 text-sky-700 border-sky-200 hover:bg-sky-200' },
               { cmd: '/writing email', label: 'Write Email', color: 'bg-violet-100 text-violet-700 border-violet-200 hover:bg-violet-200' }
             ].map(item => (
               <button 
                 key={item.cmd}
                 onClick={() => setInputText(item.cmd)}
                 className={`text-xs font-bold px-4 py-1.5 rounded-full whitespace-nowrap border transition-all transform hover:scale-105 shadow-sm ${item.color}`}
               >
                 {item.label}
               </button>
             ))}
          </div>

          {/* Image Preview */}
          {selectedImage && (
            <div className="mb-3 flex items-center">
              <div className="relative group">
                <img 
                  src={selectedImage.data} 
                  alt="Preview" 
                  className="h-16 w-16 object-cover rounded-lg border-2 border-indigo-200 shadow-sm" 
                />
                <button 
                  onClick={() => setSelectedImage(null)}
                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 transition-colors"
                >
                  <X size={12} />
                </button>
              </div>
              <span className="ml-3 text-xs text-slate-500 font-medium italic">Image attached</span>
            </div>
          )}

          {/* Input Bar */}
          <div className="flex items-end gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all shadow-inner">
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-3 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
              title="Attach Image"
            >
              <Paperclip size={20} />
            </button>
            
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if(e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder="Ask me anything about English 12 (e.g., /mocktest, explain this image...)"
              className="flex-1 bg-transparent border-none text-slate-800 text-sm focus:ring-0 block w-full p-3 max-h-32 min-h-[44px] resize-none"
              disabled={isLoading}
              rows={1}
            />
            
            <button
              onClick={handleSendMessage}
              disabled={isLoading || (!inputText.trim() && !selectedImage)}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white p-3 rounded-xl shadow-md transition-all transform hover:scale-105 active:scale-95 flex items-center justify-center"
            >
              <Send size={18} className={isLoading ? 'animate-pulse' : ''} />
            </button>
          </div>
          
          <div className="text-center mt-2">
            <p className="text-[10px] text-slate-400 font-medium">
              Powered by Google Gemini 2.5 • Grade 12 GDPT 2018
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}