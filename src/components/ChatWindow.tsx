"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: "customer" | "agent"; text: string; error?: boolean };

export default function ChatWindow({ slug, name, greeting, compact = false }: { slug: string; name: string; greeting: string; compact?: boolean }) {
  const storageKey = `svar-conv-${slug}`;
  const [messages, setMessages] = useState<Msg[]>([{ role: "agent", text: greeting }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const conversationId = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { conversationId.current = sessionStorage.getItem(storageKey); } catch { /* storage blocked */ }
  }, [storageKey]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "customer", text }, { role: "agent", text: "" }]);

    const appendToLast = (fn: (prev: Msg) => Msg) =>
      setMessages((m) => [...m.slice(0, -1), fn(m[m.length - 1])]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business: slug, conversationId: conversationId.current, message: text }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Couldn't reach the assistant.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const raw of events) {
          if (!raw.startsWith("data: ")) continue;
          const ev = JSON.parse(raw.slice(6));
          if (ev.type === "start") {
            conversationId.current = ev.conversationId;
            try { sessionStorage.setItem(storageKey, ev.conversationId); } catch { /* storage blocked */ }
          } else if (ev.type === "text") {
            appendToLast((prev) => ({ ...prev, text: prev.text + ev.delta }));
          } else if (ev.type === "error") {
            appendToLast(() => ({ role: "agent", text: ev.message, error: true }));
          }
        }
      }
    } catch (err) {
      appendToLast(() => ({ role: "agent", text: err instanceof Error ? err.message : "Couldn't reach the assistant.", error: true }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`chat ${compact ? "chat-compact" : ""}`}>
      <header className="chat-head">
        <span className="chat-avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
        <div>
          <b>{name}</b>
          <small>AI front desk · usually replies in seconds</small>
        </div>
      </header>
      <div className="chat-list" ref={listRef} role="log" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role} ${m.error ? "error" : ""}`}>
            {m.text || <span className="typing" aria-label="Typing"><i /><i /><i /></span>}
          </div>
        ))}
      </div>
      <form className="chat-input" onSubmit={send}>
        <label htmlFor="chat-msg" className="sr-only">Message</label>
        <input id="chat-msg" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your message" autoComplete="off" maxLength={2000} />
        <button type="submit" disabled={busy || !input.trim()}>Send</button>
      </form>
      <p className="chat-foot">Powered by Svar</p>
    </div>
  );
}
