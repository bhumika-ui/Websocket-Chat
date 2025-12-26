import { useState, useRef, useEffect, useCallback } from "react";
import EmojiPicker from "emoji-picker-react";
import { getSocket } from "../socket";
import { getGroups, getGroupMessages, createGroup, addGroupMembers, removeGroupMembers, leaveGroup, deleteGroup, uploadFile } from "../api";

export default function GroupChat({ users, userId }) {
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [conversations, setConversations] = useState({});
  const [text, setText] = useState("");
  const [typingUsers, setTypingUsers] = useState({});
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editText, setEditText] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const messagesEndRef = useRef(null);
  const emojiPickerRef = useRef(null);
  
  // Convert userId to string for consistent comparison
  const currentUserId = String(userId);

  useEffect(() => {
    getGroups().then(setGroups).catch(console.error);
  }, []);

  const handleWsMessage = useCallback((ev) => {
    try {
      const payload = JSON.parse(ev.data);

      if (payload.type === "group_message") {
        setConversations((prev) => ({
          ...prev,
          [payload.groupId]: [...(prev[payload.groupId] || []), payload],
        }));
      }

      if (payload.type === "group_typing") {
        const key = `${payload.groupId}_${payload.from.id}`;
        if (payload.isTyping) {
          setTypingUsers((prev) => ({ ...prev, [key]: payload.from }));
        } else {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
      }

      if (payload.type === "group_edit") {
        setConversations((prev) => ({
          ...prev,
          [payload.groupId]: (prev[payload.groupId] || []).map((m) =>
            m.id === payload.id ? { ...m, message: payload.newText, edited: true } : m
          ),
        }));
      }

      if (payload.type === "group_delete") {
        setConversations((prev) => ({
          ...prev,
          [payload.groupId]: (prev[payload.groupId] || []).filter((m) => m.id !== payload.id),
        }));
      }
    } catch (e) {
      console.error("Error parsing WS message", e);
    }
  }, []);

  useEffect(() => {
    const ws = getSocket();
    if (!ws) return;

    ws.addEventListener("message", handleWsMessage);
    return () => ws.removeEventListener("message", handleWsMessage);
  }, [handleWsMessage]);

  useEffect(() => {
    if (!selectedGroup) return;
    if (conversations[selectedGroup._id]?.length > 0) return;

    getGroupMessages(selectedGroup._id)
      .then((messages) => {
        if (messages.length > 0) {
          setConversations((prev) => ({ ...prev, [selectedGroup._id]: messages }));
        }
      })
      .catch(console.error);
  }, [selectedGroup]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversations, selectedGroup]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const sendMessage = async () => {
    if ((!text.trim() && !selectedFile) || !selectedGroup) return;
    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    let fileData = null;
    if (selectedFile) {
      setUploading(true);
      try {
        fileData = await uploadFile(selectedFile);
      } catch (err) {
        alert("File upload failed");
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    ws.send(JSON.stringify({
      type: "group_message",
      groupId: selectedGroup._id,
      message: text,
      fileUrl: fileData?.url || null,
      fileName: fileData?.originalName || null,
      fileType: selectedFile?.type?.startsWith("image/") ? "image" : "document",
    }));

    setText("");
    setSelectedFile(null);
    ws.send(JSON.stringify({ type: "group_typing", groupId: selectedGroup._id, isTyping: false }));
  };

  const handleTyping = (e) => {
    setText(e.target.value);
    if (!selectedGroup) return;
    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "group_typing", groupId: selectedGroup._id, isTyping: e.target.value.length > 0 }));
  };

  const handleEditMessage = (msg) => {
    setEditingMessage(msg);
    setEditText(msg.message);
    setSelectedMessage(null);
  };

  const submitEdit = () => {
    if (!editingMessage || !editText.trim()) return;
    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "group_edit", id: editingMessage.id, newText: editText }));
    setEditingMessage(null);
    setEditText("");
  };

  const handleDeleteMessage = (msg) => {
    if (!window.confirm("Delete this message?")) return;
    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "group_delete", id: msg.id }));
    setSelectedMessage(null);
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || selectedMembers.length === 0) return;
    try {
      const group = await createGroup(newGroupName, "", selectedMembers);
      setGroups((prev) => [group, ...prev]);
      setShowCreateGroup(false);
      setNewGroupName("");
      setSelectedMembers([]);
    } catch (err) {
      alert("Failed to create group");
    }
  };

  const handleAddMembers = async (memberIds) => {
    if (!selectedGroup) return;
    try {
      const updated = await addGroupMembers(selectedGroup._id, memberIds);
      setGroups((prev) => prev.map((g) => (g._id === updated._id ? updated : g)));
      setSelectedGroup(updated);
      setShowAddMembers(false);
    } catch (err) {
      alert("Failed to add members");
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!selectedGroup || !window.confirm("Remove this member?")) return;
    try {
      const updated = await removeGroupMembers(selectedGroup._id, memberId);
      setGroups((prev) => prev.map((g) => (g._id === updated._id ? updated : g)));
      setSelectedGroup(updated);
    } catch (err) {
      alert("Failed to remove member");
    }
  };

  const handleLeaveGroup = async () => {
    if (!selectedGroup || !window.confirm("Leave this group?")) return;
    try {
      await leaveGroup(selectedGroup._id);
      setGroups((prev) => prev.filter((g) => g._id !== selectedGroup._id));
      setSelectedGroup(null);
    } catch (err) {
      alert(err.response?.data?.error || "Failed to leave group");
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup || !window.confirm("Delete this group? All messages will be lost.")) return;
    try {
      await deleteGroup(selectedGroup._id);
      setGroups((prev) => prev.filter((g) => g._id !== selectedGroup._id));
      setSelectedGroup(null);
    } catch (err) {
      alert("Failed to delete group");
    }
  };

  const getConversation = () => (selectedGroup ? conversations[selectedGroup._id] || [] : []);
  const getDisplayName = (user) => user?.name || user?.email?.split("@")[0] || "User";
  const isAdmin = String(selectedGroup?.admin?._id) === currentUserId;

  const getTypingText = () => {
    if (!selectedGroup) return null;
    const typing = Object.entries(typingUsers)
      .filter(([key]) => key.startsWith(selectedGroup._id))
      .map(([, user]) => user.email?.split("@")[0]);
    if (typing.length === 0) return null;
    if (typing.length === 1) return `${typing[0]} is typing...`;
    return `${typing.slice(0, 2).join(", ")} are typing...`;
  };

  const onEmojiClick = (emojiData) => {
    if (editingMessage) setEditText((prev) => prev + emojiData.emoji);
    else setText((prev) => prev + emojiData.emoji);
    setShowEmojiPicker(false);
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("File too large. Max 5MB");
        return;
      }
      setSelectedFile(file);
    }
  };

  const toggleMember = (uid) => {
    setSelectedMembers((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };


  return (
    <div className="flex h-full">
      {/* Groups List */}
      <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="font-semibold text-gray-800">Groups</h3>
          <button
            onClick={() => setShowCreateGroup(true)}
            className="p-2 bg-blue-500 text-white rounded-full hover:bg-blue-600 transition"
            title="Create Group"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {groups.length === 0 ? (
            <div className="p-4 text-center text-gray-500 text-sm">No groups yet. Create one!</div>
          ) : (
            groups.map((group) => {
              const lastMsg = (conversations[group._id] || []).slice(-1)[0];
              return (
                <div
                  key={group._id}
                  onClick={() => { setSelectedGroup(group); setShowGroupInfo(false); }}
                  className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition ${
                    selectedGroup?._id === group._id ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center text-white font-semibold">
                      {group.name[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-800 truncate">{group.name}</span>
                        {lastMsg && (
                          <span className="text-xs text-gray-400">
                            {new Date(lastMsg.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500 truncate">
                        {lastMsg ? `${lastMsg.from.email?.split("@")[0]}: ${lastMsg.message || "📎 File"}` : `${group.members.length} members`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedGroup ? (
          <>
            {/* Header */}
            <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3 cursor-pointer" onClick={() => setShowGroupInfo(!showGroupInfo)}>
                <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white font-semibold">
                  {selectedGroup.name[0].toUpperCase()}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">{selectedGroup.name}</h3>
                  <p className="text-xs text-gray-500">
                    {getTypingText() || `${selectedGroup.members.length} members`}
                  </p>
                </div>
              </div>
              <button onClick={() => setShowGroupInfo(!showGroupInfo)} className="p-2 hover:bg-gray-100 rounded-full">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
            </div>

            <div className="flex-1 flex overflow-hidden">
              {/* Messages */}
              <div className={`flex-1 flex flex-col ${showGroupInfo ? "w-2/3" : "w-full"}`}>
                <div className="flex-1 overflow-y-auto p-4 bg-gray-50" onClick={() => setSelectedMessage(null)}>
                  {getConversation().length === 0 ? (
                    <div className="h-full flex items-center justify-center text-gray-400">No messages yet</div>
                  ) : (
                    getConversation().map((msg, i) => {
                      const isMine = String(msg.from.id) === currentUserId;
                      const isSelected = selectedMessage?.id === msg.id;
                      return (
                        <div key={msg.id || i} className={`flex mb-3 ${isMine ? "justify-end" : "justify-start"}`}>
                          <div className="relative group">
                            {!isMine && (
                              <p className="text-xs text-gray-500 mb-1 ml-1">{getDisplayName(msg.from)}</p>
                            )}
                            <div
                              onClick={(e) => { e.stopPropagation(); if (isMine) setSelectedMessage(isSelected ? null : msg); }}
                              className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl cursor-pointer ${
                                isMine ? "bg-blue-500 text-white rounded-br-sm" : "bg-white text-gray-800 rounded-bl-sm shadow-sm"
                              } ${isSelected ? "ring-2 ring-blue-300" : ""}`}
                            >
                              {msg.fileUrl && (
                                msg.fileType === "image" ? (
                                  <img src={msg.fileUrl} alt={msg.fileName} className="max-w-full rounded-lg mb-2 cursor-pointer" onClick={(e) => { e.stopPropagation(); window.open(msg.fileUrl, "_blank"); }} />
                                ) : (
                                  <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`flex items-center gap-2 p-2 rounded-lg mb-2 ${isMine ? "bg-blue-400" : "bg-gray-100"}`}>
                                    <span>📎</span><span className="text-sm truncate max-w-[150px]">{msg.fileName || "Download"}</span>
                                  </a>
                                )
                              )}
                              {msg.message && <p className="break-words">{msg.message}</p>}
                              <div className={`flex items-center gap-1 text-xs mt-1 ${isMine ? "text-blue-100" : "text-gray-400"}`}>
                                <span>{new Date(msg.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                {msg.edited === true || msg.edited === 1 ? <span className="italic">· edited</span> : null}
                              </div>
                            </div>
                            {isSelected && isMine && (
                              <div className="absolute top-full mt-1 right-0 bg-white rounded-lg shadow-lg border py-1 z-10" onClick={(e) => e.stopPropagation()}>
                                <button onClick={() => handleEditMessage(msg)} className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2">✏️ Edit</button>
                                <button onClick={() => handleDeleteMessage(msg)} className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 text-red-500 flex items-center gap-2">🗑️ Delete</button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-4 bg-white border-t border-gray-200">
                  {editingMessage && (
                    <div className="flex items-center justify-between mb-2 px-3 py-2 bg-blue-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="text-blue-500">✏️</span>
                        <p className="text-sm text-gray-600 truncate max-w-xs">{editingMessage.message}</p>
                      </div>
                      <button onClick={() => { setEditingMessage(null); setEditText(""); }} className="text-gray-400 hover:text-gray-600">✕</button>
                    </div>
                  )}
                  {selectedFile && (
                    <div className="flex items-center gap-2 mb-2 px-3 py-2 bg-gray-100 rounded-lg">
                      <span>📎</span>
                      <span className="text-sm truncate flex-1">{selectedFile.name}</span>
                      <button onClick={() => setSelectedFile(null)} className="text-gray-400 hover:text-gray-600">✕</button>
                    </div>
                  )}
                  <div className="flex items-center gap-2 relative">
                    <div className="relative" ref={emojiPickerRef}>
                      <button onClick={() => setShowEmojiPicker(!showEmojiPicker)} className="p-2 hover:bg-gray-100 rounded-full text-gray-500">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </button>
                      {showEmojiPicker && (
                        <div className="absolute bottom-12 left-0 z-50">
                          <EmojiPicker onEmojiClick={onEmojiClick} width={320} height={400} />
                        </div>
                      )}
                    </div>
                    <label className="p-2 hover:bg-gray-100 rounded-full text-gray-500 cursor-pointer">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                      <input type="file" className="hidden" onChange={handleFileSelect} />
                    </label>
                    {editingMessage ? (
                      <>
                        <input value={editText} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submitEdit()} className="flex-1 px-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-blue-400" />
                        <button onClick={submitEdit} className="px-4 py-2 bg-blue-500 text-white rounded-full hover:bg-blue-600">Save</button>
                      </>
                    ) : (
                      <>
                        <input value={text} onChange={handleTyping} onKeyDown={(e) => e.key === "Enter" && sendMessage()} placeholder="Type a message..." className="flex-1 px-4 py-2 border rounded-full focus:outline-none focus:ring-2 focus:ring-blue-400" disabled={uploading} />
                        <button onClick={sendMessage} disabled={uploading || (!text.trim() && !selectedFile)} className="px-4 py-2 bg-blue-500 text-white rounded-full hover:bg-blue-600 disabled:opacity-50">
                          {uploading ? "..." : "Send"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Group Info Panel */}
              {showGroupInfo && (
                <div className="w-80 bg-white border-l border-gray-200 overflow-y-auto">
                  <div className="p-4 border-b">
                    <div className="flex justify-center mb-4">
                      <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center text-white text-3xl font-semibold">
                        {selectedGroup.name[0].toUpperCase()}
                      </div>
                    </div>
                    <h3 className="text-center font-semibold text-lg">{selectedGroup.name}</h3>
                    <p className="text-center text-sm text-gray-500">{selectedGroup.members.length} members</p>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium text-gray-700">Members</h4>
                      {isAdmin && (
                        <button onClick={() => setShowAddMembers(true)} className="text-blue-500 text-sm hover:text-blue-600">Add</button>
                      )}
                    </div>
                    {selectedGroup.members.map((member) => (
                      <div key={member._id} className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white text-sm overflow-hidden">
                            {member.avatar ? <img src={member.avatar} className="w-full h-full object-cover" /> : getDisplayName(member)[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{getDisplayName(member)}</p>
                            {member._id === selectedGroup.admin._id && <span className="text-xs text-green-500">Admin</span>}
                          </div>
                        </div>
                        {isAdmin && String(member._id) !== currentUserId && (
                          <button onClick={() => handleRemoveMember(member._id)} className="text-red-500 text-xs hover:text-red-600">Remove</button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="p-4 border-t">
                    {isAdmin ? (
                      <button onClick={handleDeleteGroup} className="w-full py-2 text-red-500 hover:bg-red-50 rounded-lg">Delete Group</button>
                    ) : (
                      <button onClick={handleLeaveGroup} className="w-full py-2 text-red-500 hover:bg-red-50 rounded-lg">Leave Group</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-gray-50 text-gray-400">
            Select a group or create one to start chatting
          </div>
        )}
      </div>


      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-96 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Create New Group</h3>
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Group name"
              className="w-full px-4 py-2 border rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
            <p className="text-sm text-gray-600 mb-2">Select members:</p>
            <div className="max-h-60 overflow-y-auto border rounded-lg mb-4">
              {users.map((user) => (
                <div
                  key={user._id}
                  onClick={() => toggleMember(user._id)}
                  className={`p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50 ${
                    selectedMembers.includes(user._id) ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white text-sm overflow-hidden">
                    {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : getDisplayName(user)[0].toUpperCase()}
                  </div>
                  <span className="flex-1">{getDisplayName(user)}</span>
                  {selectedMembers.includes(user._id) && <span className="text-blue-500">✓</span>}
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setShowCreateGroup(false); setNewGroupName(""); setSelectedMembers([]); }} className="flex-1 py-2 border rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleCreateGroup} disabled={!newGroupName.trim() || selectedMembers.length === 0} className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50">Create</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Members Modal */}
      {showAddMembers && selectedGroup && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-96 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Add Members</h3>
            <div className="max-h-60 overflow-y-auto border rounded-lg mb-4">
              {users
                .filter((u) => !selectedGroup.members.some((m) => m._id === u._id))
                .map((user) => (
                  <div
                    key={user._id}
                    onClick={() => toggleMember(user._id)}
                    className={`p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50 ${
                      selectedMembers.includes(user._id) ? "bg-blue-50" : ""
                    }`}
                  >
                    <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white text-sm overflow-hidden">
                      {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : getDisplayName(user)[0].toUpperCase()}
                    </div>
                    <span className="flex-1">{getDisplayName(user)}</span>
                    {selectedMembers.includes(user._id) && <span className="text-blue-500">✓</span>}
                  </div>
                ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setShowAddMembers(false); setSelectedMembers([]); }} className="flex-1 py-2 border rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleAddMembers(selectedMembers)} disabled={selectedMembers.length === 0} className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50">Add</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
