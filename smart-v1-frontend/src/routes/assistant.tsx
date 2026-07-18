import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { Bot, Send, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { postChat } from "@/services/api";

export const Route = createFileRoute("/assistant")({
  component: AssistantPage,
});

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: string[];
};

function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello! I am SmartGrid AI. Ask me about energy consumption, anomalies, or household forecasts.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const userMessage: Message = { role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const data = await postChat(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
          sources: data.sources ?? [],
        },
      ]);
    } catch (error) {
      console.error("assistant chat failed", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Sorry, I couldn't reach the model. Make sure the FastAPI backend is running on the port configured in VITE_API_URL.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppShell>
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
          Assistant
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Ask <span className="text-teal">SmartGrid AI</span>
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Powered by Hybrid RAG (Vector Search + Text-to-SQL). Ask about specific
          houses, exact numbers, or general trends.
        </p>
      </motion.header>

      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="panel p-0 max-w-4xl flex flex-col h-[70vh]"
      >
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((msg, idx) => (
            <MessageBubble key={idx} msg={msg} />
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-muted-foreground text-sm pl-12">
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing database and vector store...
            </div>
          )}
        </div>

        <div className="border-t border-panel-border p-4 flex items-center gap-3 bg-white/[0.02] rounded-b-xl">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Ask about MAC003933's consumption on 2013-10-04..."
            className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground/60"
            disabled={isLoading}
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="bg-teal/20 hover:bg-teal/30 text-teal border border-teal/40 rounded-lg p-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </motion.section>
    </AppShell>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const [showSources, setShowSources] = useState(false);
  const isUser = msg.role === "user";

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
          isUser ? "bg-white/10" : "bg-teal/10 border border-teal/40"
        }`}
      >
        {isUser ? (
          <span className="text-xs font-bold">You</span>
        ) : (
          <Bot className="h-4 w-4 text-teal" />
        )}
      </div>

      <div
        className={`max-w-[75%] ${isUser ? "items-end" : "items-start"} flex flex-col gap-2`}
      >
        <div
          className={`rounded-xl p-3 text-sm ${
            isUser
              ? "bg-white/10 text-white rounded-tr-none"
              : "bg-white/[0.05] border border-panel-border rounded-tl-none"
          }`}
        >
          <p className="whitespace-pre-wrap">{msg.content}</p>
        </div>

        {msg.sources && msg.sources.length > 0 && (
          <button
            onClick={() => setShowSources(!showSources)}
            className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-muted-foreground hover:text-teal transition-colors"
          >
            {showSources ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            View {msg.sources.length} Source{msg.sources.length === 1 ? "" : "s"}
          </button>
        )}

        {showSources && msg.sources && (
          <div className="w-full space-y-2 mb-2">
            {msg.sources.map((src, i) => (
              <div
                key={i}
                className="text-xs font-mono text-muted-foreground bg-black/20 border border-panel-border rounded-lg p-2 overflow-x-auto max-h-40 overflow-y-auto"
              >
                <pre className="whitespace-pre-wrap">{src}</pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
