import React, { useState, useRef, useEffect } from "react";
import {
  FileText,
  Plus,
  Trash2,
  Menu,
  Search,
  Clock,
  Star,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Sparkles,
  Wand2,
  ChevronDown,
  Moon,
  Sun,
} from "lucide-react";

export default function App() {
  // Access ipcRenderer correctly for Electron with nodeIntegration
  const { ipcRenderer } = window.require("electron");

  // Dark mode state
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Notes state
  const [notes, setNotes] = useState([
    {
      id: 1,
      title: "Markdown Notes App",
      content:
        "<p>Start writing your notes here...</p><p>Use the toolbar above to format your text easily!</p>",
      lastModified: new Date().toISOString(),
      starred: true,
    },
  ]);

  const [currentNoteId, setCurrentNoteId] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [notification, setNotification] = useState(null);
  const [showAIMenu, setShowAIMenu] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const isUpdatingRef = useRef(false);

  const editorRef = useRef(null);

  const currentNote = notes.find((n) => n.id === currentNoteId) || notes[0];

  // Update note content in notes array
  const updateNoteContent = (content) => {
    setNotes(
      notes.map((note) =>
        note.id === currentNoteId
          ? { ...note, content, lastModified: new Date().toISOString() }
          : note
      )
    );
  };

  const showNotification = (message, type = "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // ------------------------
  // Copilot Functions
  // ------------------------
  const handleCopilotAction = async (action) => {
    setShowAIMenu(false);

    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    const text = selectedText || editorRef.current?.innerText || "";

    if (!text.trim()) {
      showNotification("Please select or write some text first.", "warning");
      return;
    }

    setIsProcessing(true);
    showNotification("Processing with AI...", "info");

    const res = await ipcRenderer.invoke("copilot-request", {
      prompt: text,
      action: action,
    });

    setIsProcessing(false);

    if (!res.success) {
      showNotification(
        "AI request failed: " + (res.error || "unknown error"),
        "error"
      );
      return;
    }

    if (selectedText) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(res.result);
      range.insertNode(textNode);
    } else {
      const resultHtml =
        "<p>" +
        res.result.replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>") +
        "</p>";
      editorRef.current.innerHTML = resultHtml;
    }

    updateNoteContent(editorRef.current.innerHTML);

    setTimeout(() => {
      editorRef.current?.focus();
    }, 100);

    showNotification("AI action completed! ✨", "success");
  };

  // ------------------------
  // Grammar Functions
  // ------------------------
  const handleGrammarCheck = async () => {
    const text = editorRef.current?.innerText || "";
    if (!text.trim()) {
      showNotification("Editor is empty.", "warning");
      return;
    }

    const res = await ipcRenderer.invoke("grammar-check", {
      text,
      language: "en-US",
      autocorrect: false,
    });
    if (!res.success) {
      showNotification(
        "Grammar check failed: " + (res.error || "unknown error"),
        "error"
      );
      return;
    }

    const matches = res.matches || [];
    if (!matches.length) {
      showNotification("No issues found 🎉", "success");
      return;
    }

    const report = matches
      .slice(0, 10)
      .map((m, i) => {
        const snippet = text.slice(m.offset, m.offset + m.length);
        const suggestion = m.replacements?.[0]?.value || "(no suggestion)";
        return `${i + 1}. "${snippet}" → ${suggestion}\n   ${m.message}`;
      })
      .join("\n\n");

    const apply = window.confirm(
      report + "\n\nApply these first suggestions automatically?"
    );
    if (apply) {
      const autoRes = await ipcRenderer.invoke("grammar-check", {
        text,
        language: "en-US",
        autocorrect: true,
      });
      if (autoRes.success && autoRes.correctedText != null) {
        isUpdatingRef.current = true;
        const correctedHtml =
          "<p>" +
          autoRes.correctedText
            .replace(/\n\n/g, "</p><p>")
            .replace(/\n/g, "<br>") +
          "</p>";
        editorRef.current.innerHTML = correctedHtml;
        updateNoteContent(correctedHtml);

        requestAnimationFrame(() => {
          editorRef.current.focus();
          const range = document.createRange();
          const sel = window.getSelection();
          range.selectNodeContents(editorRef.current);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
          isUpdatingRef.current = false;
          showNotification("Auto-correct applied ✅", "success");
        });
      } else {
        showNotification("Auto-correct failed", "error");
      }
    } else {
      editorRef.current.focus();
    }
  };

  const handleAutoCorrect = async () => {
    const text = editorRef.current?.innerText || "";
    if (!text.trim()) {
      showNotification("Editor is empty.", "warning");
      return;
    }

    const res = await ipcRenderer.invoke("grammar-check", {
      text,
      language: "en-US",
      autocorrect: true,
    });
    if (!res.success) {
      showNotification(
        "Auto-correct failed: " + (res.error || "unknown"),
        "error"
      );
      return;
    }

    if (res.correctedText != null) {
      isUpdatingRef.current = true;
      const correctedHtml =
        "<p>" +
        res.correctedText.replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>") +
        "</p>";
      editorRef.current.innerHTML = correctedHtml;
      updateNoteContent(correctedHtml);

      requestAnimationFrame(() => {
        editorRef.current.focus();
        const range = document.createRange();
        const sel = window.getSelection();
        range.selectNodeContents(editorRef.current);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        isUpdatingRef.current = false;
        showNotification("Auto-correct applied ✅", "success");
      });
    } else {
      showNotification("Nothing to correct", "info");
      editorRef.current.focus();
    }
  };

  // ------------------------
  // Helper Functions
  // ------------------------

  const createNewNote = () => {
    const newNote = {
      id: Date.now(),
      title: "Untitled Note",
      content: "<p><br></p>",
      lastModified: new Date().toISOString(),
      starred: false,
    };
    setNotes([newNote, ...notes]);
    setCurrentNoteId(newNote.id);
  };

  const deleteNote = (id) => {
    if (notes.length === 1) return;
    const filtered = notes.filter((n) => n.id !== id);
    setNotes(filtered);
    if (currentNoteId === id) {
      setCurrentNoteId(filtered[0].id);
    }
  };

  const toggleStar = (id) => {
    setNotes(
      notes.map((note) =>
        note.id === id ? { ...note, starred: !note.starred } : note
      )
    );
  };

  const updateTitle = (newTitle) => {
    setNotes(
      notes.map((note) =>
        note.id === currentNoteId ? { ...note, title: newTitle } : note
      )
    );
  };

  const executeCommand = (command, value = null) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const formatTime = (isoString) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
  };

  const filteredNotes = notes.filter(
    (note) =>
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getPreview = (content) => {
    const temp = document.createElement("div");
    temp.innerHTML = content;
    return temp.textContent.substring(0, 80);
  };

  const handleInput = () => {
    if (editorRef.current) {
      updateNoteContent(editorRef.current.innerHTML);
    }
  };

  useEffect(() => {
    if (editorRef.current && currentNote && !isUpdatingRef.current) {
      if (editorRef.current.innerHTML !== currentNote.content) {
        editorRef.current.innerHTML = currentNote.content;
      }
    }
  }, [currentNoteId, currentNote]);

  return (
    <div
      className={`h-screen w-screen flex relative overflow-hidden transition-colors duration-300 ${
        isDarkMode
          ? "bg-gradient-to-br from-gray-800 via-gray-900 to-black"
          : "bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50"
      }`}
    >
      {/* Notification Toast */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 px-6 py-3 rounded-lg shadow-lg transform transition-all duration-300 ${
            notification.type === "success"
              ? "bg-emerald-500"
              : notification.type === "error"
              ? "bg-rose-500"
              : notification.type === "warning"
              ? "bg-amber-500"
              : "bg-teal-500"
          } ${isDarkMode ? "text-white" : "text-gray-900"}`}
        >
          {notification.message}
        </div>
      )}

      {/* Dark Mode Toggle - Floating Button */}
      <button
        onClick={() => setIsDarkMode(!isDarkMode)}
        className={`fixed bottom-6 right-6 z-50 p-4 rounded-full shadow-2xl transition-all duration-300 transform hover:scale-110 border-4 ${
          isDarkMode
            ? "bg-gradient-to-r from-yellow-400 to-orange-400 text-gray-900 border-orange-500"
            : "bg-gradient-to-r from-gray-800 to-gray-900 text-white border-gray-700"
        }`}
        title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
      >
        {isDarkMode ? <Sun size={24} /> : <Moon size={24} />}
      </button>

      {/* Animated Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className={`absolute top-20 left-20 w-72 h-72 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob ${
            isDarkMode ? "bg-teal-500" : "bg-emerald-300"
          }`}
        ></div>
        <div
          className={`absolute top-40 right-20 w-72 h-72 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob animation-delay-2000 ${
            isDarkMode ? "bg-cyan-500" : "bg-teal-300"
          }`}
        ></div>
        <div
          className={`absolute -bottom-32 left-40 w-72 h-72 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob animation-delay-4000 ${
            isDarkMode ? "bg-blue-500" : "bg-cyan-300"
          }`}
        ></div>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-80" : "w-0"
        } backdrop-blur-xl border-r transition-all duration-500 overflow-hidden flex flex-col shadow-xl relative z-10 ${
          isDarkMode
            ? "bg-gray-900/95 border-gray-700 shadow-teal-500/20"
            : "bg-white/90 border-teal-200 shadow-teal-500/10"
        }`}
      >
        <div
          className={`p-6 border-b ${
            isDarkMode ? "border-gray-700" : "border-teal-200"
          }`}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <FileText
                className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                size={28}
              />
              <h1
                className={`text-2xl font-bold ${
                  isDarkMode ? "text-white drop-shadow-md" : "text-gray-900"
                }`}
              >
                Notes
              </h1>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className={`p-2 rounded-lg transition-all duration-300 ${
                isDarkMode
                  ? "hover:bg-gray-800 text-teal-400"
                  : "hover:bg-teal-50 text-teal-600"
              }`}
            >
              <Menu size={20} />
            </button>
          </div>

          <div className="relative">
            <Search
              className={`absolute left-3 top-1/2 transform -translate-y-1/2 ${
                isDarkMode ? "text-gray-400" : "text-teal-500"
              }`}
              size={18}
            />
            <input
              type="text"
              placeholder="Search notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full pl-10 pr-4 py-2.5 border rounded-lg outline-none focus:ring-2 transition-all duration-300 ${
                isDarkMode
                  ? "bg-gray-800 border-gray-700 focus:ring-teal-500 text-white placeholder-gray-400"
                  : "bg-teal-50 border-teal-200 focus:ring-teal-400 text-gray-900 placeholder-gray-500"
              }`}
            />
          </div>

          <button
            onClick={createNewNote}
            className={`w-full mt-4 flex items-center justify-center gap-2 text-white px-4 py-3 rounded-lg hover:shadow-lg hover:scale-105 transition-all duration-300 ${
              isDarkMode
                ? "bg-gradient-to-r from-teal-600 to-cyan-600"
                : "bg-gradient-to-r from-teal-600 to-cyan-600"
            }`}
          >
            <Plus size={20} />
            <span className="font-medium">New Note</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredNotes.map((note) => (
            <div
              key={note.id}
              onClick={() => setCurrentNoteId(note.id)}
              className={`p-4 border-b cursor-pointer transition-all duration-300 ${
                isDarkMode
                  ? `border-gray-800 hover:bg-gray-800/50 ${
                      currentNoteId === note.id
                        ? "bg-gray-800/80 border-l-4 border-l-teal-500"
                        : ""
                    }`
                  : `border-teal-100 hover:bg-teal-50/50 ${
                      currentNoteId === note.id
                        ? "bg-teal-100/70 border-l-4 border-l-teal-600"
                        : ""
                    }`
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <h3
                  className={`font-semibold truncate flex-1 ${
                    isDarkMode ? "text-white" : "text-gray-900"
                  }`}
                >
                  {note.title}
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStar(note.id);
                    }}
                    className={`p-1 rounded transition-all duration-300 ${
                      isDarkMode ? "hover:bg-gray-700" : "hover:bg-teal-200"
                    }`}
                  >
                    <Star
                      size={16}
                      className={
                        note.starred
                          ? "fill-amber-400 text-amber-400"
                          : isDarkMode
                          ? "text-gray-500"
                          : "text-gray-400"
                      }
                    />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    className={`p-1 rounded transition-all duration-300 ${
                      isDarkMode ? "hover:bg-gray-700" : "hover:bg-rose-100"
                    }`}
                  >
                    <Trash2 size={16} className="text-rose-500" />
                  </button>
                </div>
              </div>
              <p
                className={`text-sm line-clamp-2 mb-2 ${
                  isDarkMode ? "text-gray-300" : "text-gray-700"
                }`}
              >
                {getPreview(note.content)}
              </p>
              <div
                className={`flex items-center gap-1 text-xs ${
                  isDarkMode ? "text-teal-400" : "text-teal-600"
                }`}
              >
                <Clock size={12} />
                <span>{formatTime(note.lastModified)}</span>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`flex-1 flex flex-col overflow-hidden backdrop-blur-sm relative z-10 ${
          isDarkMode ? "bg-gray-900/80" : "bg-white/80"
        }`}
      >
        {/* Top Bar (Sticky) */}
        <header
          className={`sticky top-0 z-20 border-b px-6 py-4 backdrop-blur-md shadow-sm ${
            isDarkMode
              ? "border-gray-700 bg-gray-900/95"
              : "border-teal-200 bg-white/95"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className={`p-2 rounded-lg transition-all duration-300 transform hover:scale-110 ${
                    isDarkMode
                      ? "hover:bg-gray-800 text-teal-400"
                      : "hover:bg-teal-50 text-teal-600"
                  }`}
                >
                  <Menu size={24} />
                </button>
              )}

              <input
                type="text"
                value={currentNote.title}
                onChange={(e) => updateTitle(e.target.value)}
                placeholder="Untitled"
                className={`text-2xl font-bold outline-none border-2 px-4 py-2 rounded-lg transition-all duration-300 min-w-[400px] bg-transparent ${
                  isDarkMode 
                    ? 'text-white placeholder-gray-400 focus:bg-gray-800/50 border-white' 
                    : 'text-gray-900 placeholder-gray-400 focus:bg-teal-50 border-black'
                }`}
              />
            </div>

            <div>
              <button
                onClick={async () => {
                  const res = await ipcRenderer.invoke(
                    "save-note",
                    currentNote
                  );
                  if (res.success) {
                    showNotification(`Note saved at ${res.path}`, "success");
                  } else {
                    showNotification("Save cancelled", "info");
                  }
                  editorRef.current?.focus();
                }}
                className={`px-5 py-2.5 rounded-lg transition shadow-md font-semibold border-2 ${
                  isDarkMode
                    ? "bg-teal-600 text-white hover:bg-teal-700 border-teal-700"
                    : "bg-teal-400 text-gray-900 hover:bg-teal-500 border-teal-500"
                }`}
                title="Save Note"
              >
                Save
              </button>
            </div>
          </div>

          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1 mt-2 flex-wrap">
            <button
              onClick={() => executeCommand("bold")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Bold"
            >
              <Bold size={18} />
            </button>
            <button
              onClick={() => executeCommand("italic")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Italic"
            >
              <Italic size={18} />
            </button>
            <button
              onClick={() => executeCommand("underline")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Underline"
            >
              <Underline size={18} />
            </button>
            <div
              className={`w-px h-6 mx-1 ${
                isDarkMode ? "bg-gray-600" : "bg-gray-400"
              }`}
            ></div>
            <button
              onClick={() => executeCommand("insertUnorderedList")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Bullet List"
            >
              <List size={18} />
            </button>
            <button
              onClick={() => executeCommand("insertOrderedList")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Numbered List"
            >
              <ListOrdered size={18} />
            </button>
            <div
              className={`w-px h-6 mx-1 ${
                isDarkMode ? "bg-gray-600" : "bg-gray-400"
              }`}
            ></div>
            <button
              onClick={() => executeCommand("justifyLeft")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Align Left"
            >
              <AlignLeft size={18} />
            </button>
            <button
              onClick={() => executeCommand("justifyCenter")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Align Center"
            >
              <AlignCenter size={18} />
            </button>
            <button
              onClick={() => executeCommand("justifyRight")}
              className={`p-2.5 rounded-lg transition-all duration-300 border-2 ${
                isDarkMode
                  ? "bg-gray-700 hover:bg-gray-600 text-white border-gray-600"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border-gray-400 shadow"
              }`}
              title="Align Right"
            >
              <AlignRight size={18} />
            </button>

            {/* Grammar Buttons */}
            <div
              className={`w-px h-6 mx-1 ${
                isDarkMode ? "bg-gray-600" : "bg-gray-400"
              }`}
            ></div>
            <button
              onClick={handleGrammarCheck}
              className={`ml-2 px-4 py-2.5 rounded-lg transition shadow-md font-semibold border-2 ${
                isDarkMode
                  ? "bg-amber-600 text-white border-amber-700 hover:bg-amber-700"
                  : "bg-amber-500 text-gray-900 border-amber-600 hover:bg-amber-600"
              }`}
              title="Check Grammar"
            >
              Check Grammar
            </button>
            <button
              onClick={handleAutoCorrect}
              className={`ml-1 px-4 py-2.5 rounded-lg transition shadow-md font-semibold border-2 ${
                isDarkMode
                  ? "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700"
                  : "bg-emerald-500 text-gray-900 border-emerald-600 hover:bg-emerald-600"
              }`}
              title="Auto-Correct"
            >
              Auto-Correct
            </button>

            {/* AI Copilot Dropdown */}
            <div
              className={`w-px h-6 mx-1 ${
                isDarkMode ? "bg-gray-600" : "bg-teal-200"
              }`}
            ></div>
            <div className="relative ml-2">
              <button
                onClick={() => setShowAIMenu(!showAIMenu)}
                disabled={isProcessing}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-md transition font-semibold border-2 ${
                  isProcessing
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:shadow-lg"
                } ${
                  isDarkMode
                    ? "bg-gray-700 text-white border-teal-500 hover:bg-gray-600"
                    : "bg-cyan-500 text-gray-900 border-cyan-600 hover:bg-cyan-600"
                }`}
                title="AI Assistant"
              >
                <Sparkles size={18} />
                <span>{isProcessing ? "Processing..." : "AI Assistant"}</span>
                <ChevronDown size={16} />
              </button>

              {showAIMenu && !isProcessing && (
                <div
                  className={`absolute top-full left-0 mt-2 rounded-lg shadow-xl border py-2 z-30 min-w-[200px] ${
                    isDarkMode
                      ? "bg-gray-800 border-gray-700"
                      : "bg-white border-teal-200"
                  }`}
                >
                  <button
                    onClick={() => handleCopilotAction("code")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Wand2
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Code</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("improve")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Wand2
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Improve Writing</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("complete")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Sparkles
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Complete Text</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("fix")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Wand2
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Fix Grammar</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("summarize")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <FileText
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Summarize</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("expand")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Plus
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Expand</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("rephrase")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <Wand2
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Rephrase</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("bullets")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <List
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>To Bullet Points</span>
                  </button>
                  <div
                    className={`border-t my-2 ${
                      isDarkMode ? "border-gray-700" : "border-teal-200"
                    }`}
                  ></div>
                  <button
                    onClick={() => handleCopilotAction("professional")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <FileText
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Make Professional</span>
                  </button>
                  <button
                    onClick={() => handleCopilotAction("casual")}
                    className={`w-full px-4 py-2 text-left transition flex items-center gap-2 ${
                      isDarkMode
                        ? "hover:bg-gray-700 text-white"
                        : "hover:bg-teal-50 text-gray-900"
                    }`}
                  >
                    <FileText
                      size={16}
                      className={isDarkMode ? "text-teal-400" : "text-teal-600"}
                    />
                    <span>Make Casual</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Editor Area */}
        <div className="flex-1 overflow-hidden">
          <div
            ref={editorRef}
            contentEditable
            onInput={handleInput}
            className={`editor-content w-full h-full px-8 py-6 text-base leading-relaxed overflow-y-auto outline-none transition-all duration-300 ${
              isDarkMode
                ? "text-white bg-transparent focus:bg-gray-800/30"
                : "text-gray-900 bg-transparent focus:bg-white/50"
            }`}
            style={{
              fontFamily:
                'system-ui, -apple-system, "SF Pro Display", sans-serif',
              caretColor: isDarkMode ? "#ffffff" : "#000000",
            }}
            suppressContentEditableWarning
          />
        </div>
      </main>
    </div>
  );
}
