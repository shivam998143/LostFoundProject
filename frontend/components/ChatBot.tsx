"use client";
import { useState } from "react";

export default function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{role: string, content: string}[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = async () => {
    if (!input.trim()) return;

    // 1. Add user's message to the screen instantly
    const newMessages = [...messages, { role: "user", content: input }];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);

    try {
      // 2. Get the login token (The AI only talks to verified students!)
      const token = localStorage.getItem("token");

      // 3. Send the message and history to our new Python route
      const response = await fetch("http://127.0.0.1:8000/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: input,
          history: messages, // Send past messages so AI remembers context
        }),
      });

      if (!response.ok) throw new Error("Failed to talk to AI");

      const data = await response.json();

      // 4. Add the AI's response to the screen
      setMessages([...newMessages, { role: "assistant", content: data.response }]);
    } catch (error) {
      console.error(error);
      setMessages([...newMessages, { role: "assistant", content: "Sorry, I am offline right now!" }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* The Chat Window */}
      {isOpen && (
        <div className="bg-white w-80 h-96 rounded-lg shadow-2xl flex flex-col border border-gray-200 mb-4 overflow-hidden">
          {/* Header */}
          <div className="bg-blue-600 text-white p-4 font-bold flex justify-between items-center">
            <span>🤖 Lost & Found AI</span>
            <button onClick={() => setIsOpen(false)} className="text-white hover:text-gray-200">
              ✖
            </button>
          </div>

          {/* Messages Area */}
          <div className="flex-1 p-4 overflow-y-auto bg-gray-50 flex flex-col gap-3">
            {messages.length === 0 && (
              <p className="text-gray-400 text-sm text-center mt-10">
                Hi! Tell me what you lost, and I will check the database for you.
              </p>
            )}
            {messages.map((msg, index) => (
              <div
                key={index}
                className={`p-2 rounded-lg max-w-[85%] text-sm ${
                  msg.role === "user"
                    ? "bg-blue-500 text-white self-end rounded-br-none"
                    : "bg-gray-200 text-gray-800 self-start rounded-bl-none"
                }`}
              >
                {msg.content}
              </div>
            ))}
            {isLoading && <div className="text-xs text-gray-400 self-start">AI is thinking...</div>}
          </div>

          {/* Input Box */}
          <div className="p-3 bg-white border-t flex gap-2">
            <input
  type="text"
  value={input}
  onChange={(e) => setInput(e.target.value)}
  onKeyDown={(e) => e.key === "Enter" && sendMessage()}
  placeholder="I lost my blue bottle..."
  className="flex-1 border rounded px-2 py-1 text-sm text-black focus:outline-blue-500"
/>
            <button
              onClick={sendMessage}
              disabled={isLoading}
              className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 disabled:bg-blue-300"
            >
              Send
            </button>
          </div>
        </div>
      )}

      {/* The Floating Toggle Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="bg-blue-600 text-white p-4 rounded-full shadow-xl hover:bg-blue-700 transition-transform transform hover:scale-110 flex items-center justify-center"
        >
          <span className="text-2xl">💬</span>
        </button>
      )}
    </div>
  );
}