import { useState, useRef, useEffect } from "react";
import EmojiPicker from "emoji-picker-react";
import { connect, disconnect, getSocket } from "../socket";
import {
  logout,
  getUsers,
  getMessages,
  getProfile,
  updateProfile,
  uploadFile,
  uploadAvatar,
  getBlockedUsers,
  blockUser,
  unblockUser,
} from "../api";
import GroupChat from "./GroupChat";
import VideoCall from "./VideoCall";

export default function Chat({ onLogout }) {
  const [connected, setConnected] = useState(false);
  const [users, setUsers] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState({});
  const [selectedUser, setSelectedUser] = useState(null);
  const [conversations, setConversations] = useState({});
  const [text, setText] = useState("");
  const [typingUsers, setTypingUsers] = useState({});
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [editText, setEditText] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [profile, setProfile] = useState({ name: "", about: "", avatar: null });
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: "", about: "" });
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [chatMode, setChatMode] = useState("private");
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [blockedByUsers, setBlockedByUsers] = useState([]);
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const messagesEndRef = useRef(null);
  const socketRef = useRef(null);
  const emojiPickerRef = useRef(null);

  const currentUser = JSON.parse(
    atob(localStorage.getItem("token").split(".")[1])
  );
  const userId = currentUser.id;

  useEffect(() => {
    getUsers()
      .then(setUsers)
      .catch((err) => console.error("Failed to fetch users", err));

    getBlockedUsers()
      .then(setBlockedUsers)
      .catch((err) => console.error("Failed to fetch block users", err));

    getProfile()
      .then((p) => {
        setProfile({
          name: p.name || "",
          about: p.about || "",
          avatar: p.avatar || null,
        });
      })
      .catch((err) => console.error("Failed to fetch profile", err));
  }, []);

  useEffect(() => {
    try {
      const ws = connect();
      socketRef.current = ws;

      ws.onopen = () => setConnected(true);
      ws.onclose = () => setConnected(false);
      ws.onerror = (err) => console.error("WS error", err);

      ws.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);

          if (payload.type === "online_users") {
            const onlineMap = {};
            payload.users.forEach((u) => {
              onlineMap[u.userId] = {
                status: u.status,
                email: u.email,
              };
            });
            setOnlineUsers((prev) => ({ ...prev, ...onlineMap }));
            return;
          }

          if (payload.type === "presence") {
            setOnlineUsers((prev) => ({
              ...prev,
              [payload.userId]: {
                status: payload.status,
                email: payload.email,
              },
            }));
            return;
          }

          if (payload.type === "private_typing") {
            const fromId = payload.from?.id;
            if (payload.isTyping) {
              setTypingUsers((prev) => ({ ...prev, [fromId]: true }));
            } else {
              setTypingUsers((prev) => {
                const next = { ...prev };
                delete next[fromId];
                return next;
              });
            }
            return;
          }

          if (payload.type === "private_message") {
            const otherUserId =
              payload.from.id === userId ? payload.to : payload.from.id;

            setConversations((prev) => ({
              ...prev,
              [otherUserId]: [...(prev[otherUserId] || []), payload],
            }));

            if(payload.from.id !== userId){
              const ws = getSocket();
              if(ws && ws.readyState === WebSocket.OPEN){
                ws.send(JSON.stringify({
                  type: "message_delivered",
                  messageId: payload.id,
                  senderId: payload.from.id
                }));
              }
            }
            return;
          }

          if(payload.type === "message_status_update"){
            setConversations((prev) => {
              const updated = {...prev};
              for(const otherUserId in updated){
                updated[otherUserId] = updated[otherUserId].map(msg => 
                  String(msg.id) === String(payload.messageId)
                    ? { ...msg, status: payload.status }
                    : msg
                );
              }
              return updated;
            });
            return;
          }

          if(payload.type === "messages_read_update"){
            setConversations((prev) => {
              const updated = { ...prev };
              if(updated[payload.by]){
                updated[payload.by] = updated[payload.by].map(msg => 
                  String(msg.from.id) === String(userId)
                    ? { ...msg, status: 'read' }
                    : msg
                );
              }
              return updated;
            });
            return;
          }

          if (payload.type === "private_edit") {
            setConversations((prev) => ({
              ...prev,
              [payload.conversationWith]: (
                prev[payload.conversationWith] || []
              ).map((m) =>
                m.id === payload.id
                  ? { ...m, message: payload.newText, edited: true }
                  : m
              ),
            }));
            return;
          }

          if (payload.type === "private_delete") {
            setConversations((prev) => ({
              ...prev,
              [payload.conversationWith]: (
                prev[payload.conversationWith] || []
              ).filter((m) => m.id !== payload.id),
            }));
            return;
          }

          if(payload.type === "user_blocked_you"){
            setBlockedByUsers(prev => [...prev, payload.by]);
            getUsers().then(updatedUsers => {
              setUsers(updatedUsers);
              setSelectedUser(prev => {
                if (prev && String(prev._id) === String(payload.by)) {
                  const updated = updatedUsers.find(u => String(u._id) === String(payload.by));
                  return updated || prev;
                }
                return prev;
              });
            }).catch(console.error);
            return;
          }

          if(payload.type === "user_unblocked_you"){
            setBlockedByUsers(prev => prev.filter(id => id !== payload.by));
            getUsers().then(updatedUsers => {
              setUsers(updatedUsers);
              setSelectedUser(prev => {
                if (prev && String(prev._id) === String(payload.by)) {
                  const updated = updatedUsers.find(u => String(u._id) === String(payload.by));
                  return updated || prev;
                }
                return prev;
              });
            }).catch(console.error);
            return;
          }

          if (payload.type === "webrtc_offer") {
            setIncomingCall({
              from: payload.from,
              offer: payload.offer,
              callType: payload.callType,
            });
            return;
          }

          if (payload.type === "call_end") {
            setActiveCall(null);
            setIncomingCall(null);
            return;
          }
        } catch (e) {
          console.error("Invalid message", e);
        }
      };

      return () => disconnect();
    } catch (err) {
      console.error("Could not connect", err);
    }
  }, [userId]);

  useEffect(() => {
    if (!selectedUser) return;

    const ws = getSocket();
    if(ws && ws.readyState === WebSocket.OPEN){
      ws.send(JSON.stringify({
        type: "messages_read",
        senderId: selectedUser._id
      }));
    }

    setConversations((prev) => {
      if(!prev[selectedUser._id]) return prev;
      return {
        ...prev,
        [selectedUser._id]: prev[selectedUser._id].map(msg => 
          String(msg.from.id) !== String(userId) 
            ? { ...msg, status: 'read' } 
            : msg
        )
      };
    });

    if (conversations[selectedUser._id]?.length > 0) return;

    getMessages(selectedUser._id)
      .then((messages) => {
        if (messages.length > 0) {
          setConversations((prev) => ({
            ...prev,
            [selectedUser._id]: messages,
          }));
        }
      })
      .catch((err) => console.error("Failed to load messages", err));
  }, [selectedUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversations, selectedUser]);

  const sendMessage = async () => {
    if ((!text.trim() && !selectedFile) || !selectedUser) return;

    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    let fileData = null;

    if (selectedFile) {
      setUploading(true);
      try {
        fileData = await uploadFile(selectedFile);
      } catch (err) {
        console.error("Upload failed", err);
        alert("File upload failed");
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    const id = crypto.randomUUID();
    ws.send(
      JSON.stringify({
        type: "private_message",
        id,
        to: selectedUser._id,
        message: text,
        fileUrl: fileData?.url || null,
        fileName: fileData?.originalName || null,
        fileType: selectedFile?.type?.startsWith("image/")
          ? "image"
          : "document",
        replyToId: replyingTo?.id || null,
        replyToMessage: replyingTo?.message || null,
        replyToSender: replyingTo?.sender || null,
      })
    );
    setText("");
    setSelectedFile(null);
    setReplyingTo(null);

    ws.send(
      JSON.stringify({
        type: "private_typing",
        to: selectedUser._id,
        isTyping: false,
      })
    );
  };

  const handleTyping = (e) => {
    setText(e.target.value);

    if (!selectedUser) return;
    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    ws.send(
      JSON.stringify({
        type: "private_typing",
        to: selectedUser._id,
        isTyping: e.target.value.length > 0,
      })
    );
  };

  const handleLogout = () => {
    disconnect();
    logout();
    onLogout && onLogout();
  };

  const getConversation = () => {
    if (!selectedUser) return [];
    return conversations[selectedUser._id] || [];
  };

  const isUserOnline = (uid) => {
    return onlineUsers[uid]?.status === "online";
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

    const targetId =
      editingMessage.from.id === userId
        ? editingMessage.to
        : editingMessage.from.id;

    ws.send(
      JSON.stringify({
        type: "private_edit",
        id: editingMessage.id,
        to: targetId,
        newText: editText,
      })
    );

    setEditingMessage(null);
    setEditText("");
  };

  const handleDeleteMessage = (msg) => {
    if (!window.confirm("Delete this message?")) return;

    const ws = getSocket();
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const targetId = msg.from.id === userId ? msg.to : msg.from.id;

    ws.send(
      JSON.stringify({
        type: "private_delete",
        id: msg.id,
        to: targetId,
      })
    );

    setSelectedMessage(null);
  };

  const cancelEdit = () => {
    setEditingMessage(null);
    setEditText("");
  };

  const openProfileEdit = () => {
    setProfileForm({ name: profile.name, about: profile.about });
    setEditingProfile(true);
    setShowProfile(true);
  };

  const saveProfile = async () => {
    try {
      const updated = await updateProfile(profileForm);
      setProfile((prev) => ({
        ...prev,
        name: updated.name || "",
        about: updated.about || "",
      }));
      setEditingProfile(false);
    } catch (err) {
      console.error("Failed to update profile", err);
    }
  };

  const getDisplayName = (user) => {
    return user.name || user.email?.split("@")[0] || "User";
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert("Image too large. Max 2MB");
      return;
    }
    try {
      const updated = await uploadAvatar(file);
      setProfile((prev) => ({ ...prev, avatar: updated.avatar }));
      const refreshedUsers = await getUsers();
      setUsers(refreshedUsers);
    } catch (err) {
      console.error("Avatar upload failed", err);
      alert("Failed to upload avatar");
    }
  };

  const onEmojiClick = (emojiData) => {
    if (editingMessage) {
      setEditText((prev) => prev + emojiData.emoji);
    } else {
      setText((prev) => prev + emojiData.emoji);
    }
    setShowEmojiPicker(false);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(event.target)
      ) {
        setShowEmojiPicker(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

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

  const handleBlockUsers = async (userId) => {
    if (!window.confirm("Block this user? They won't be able to message you."))
      return;
    try {
      await blockUser(userId);
      setBlockedUsers((prev) => [...prev, userId]);

      const ws = getSocket();
      if(ws && ws.readyState === WebSocket.OPEN){
        ws.send(JSON.stringify({
          type: "user_blocked",
          userId: userId
        }));
      }
      setSelectedUser(null);
    } catch (err) {
      alert("Failed to block user");
    }
  };

  const handleUnblockUser = async (userId) => {
    try {
      await unblockUser(userId);
      setBlockedUsers((prev) => prev.filter((id) => id !== userId));

      const ws = getSocket();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "user_unblocked",
            userId: userId,
          })
        );
      }
    } catch (err) {
      alert("Failed to unblock user");
    }
  };

  const isUserBlocked = (userId) => {
    return (
      blockedUsers.includes(Number(userId)) ||
      blockedUsers.includes(String(userId))
    );
  };

  const handleReplyMessage = (msg) => {
    setReplyingTo({
      id: msg.id,
      message: msg.message || (msg.fileUrl ? "📎File" : ""),
      sender: msg.from.email?.split("@")[0] || "User"
    });
    setSelectedMessage(null);
  };

  const cancleReply = () => {
    setReplyingTo(null);
  };

  const startCall = (type) => {
    if(!selectedUser) return;
    setActiveCall({
      remoteUser: selectedUser,
      callType: type,
      isIncoming: false
    });
  };

  const handleAcceptCall = () => {
    if(!incomingCall) return;

    const caller = users.find(u => String(u._id) === String(incomingCall.from.id));

    setActiveCall({
      remoteUser: caller || { _id: incomingCall.from.id, email: incomingCall.from.email },
      callType: incomingCall.callType,
      isIncoming: true,
      incomingOffer: incomingCall.offer
    });
    setIncomingCall(null);
  };

  const MessageStatus = ({ status, isMine }) => {
    if(!isMine) return null;

    return (
      <span className="ml-1">
        {status === "sent" && ( 
        <span className="text-gray-300">✓</span>
      )}
      {status === "delivered" && (
        <span className="text-gray-300">✓✓</span>
      )}
      {status === "read" && (
        <span className="text-blue-900">✓✓</span>
      )}
      </span>
    );
  }

  const handleRejectCall = () => {
    if(!incomingCall) return;

    const ws = getSocket();
    ws.send(JSON.stringify({
      type: "call_end",
      to: incomingCall.from.id
    }));
    setIncomingCall(null);
  };

  const handleEndCall = () => {
    setActiveCall(null);
  }

  if (chatMode === "group") {
    return (
      <div className="h-screen flex flex-col bg-gray-100">
        {/* Top Navigation */}
        <div className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setChatMode("private")}
              className="px-4 py-2 rounded-lg text-gray-600 hover:bg-gray-100"
            >
              Chats
            </button>
            <button
              onClick={() => setChatMode("group")}
              className="px-4 py-2 rounded-lg bg-blue-500 text-white"
            >
              Group Chats
            </button>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? "bg-green-500" : "bg-red-500"
                }`}
              ></span>
              <span className="text-xs text-gray-500">
                {connected ? "Connected" : "Disconnected"}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-gray-400 hover:text-red-500"
              title="Logout"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden">
          <GroupChat users={users} userId={userId} />
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <div className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setChatMode("private")}
            className="px-4 py-2 rounded-lg bg-blue-500 text-white"
          >
            Chats
          </button>
          <button
            onClick={() => setChatMode("group")}
            className="px-4 py-2 rounded-lg text-gray-600 hover:bg-gray-100"
          >
            Group Chats
          </button>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? "bg-green-500" : "bg-red-500"
              }`}
            ></span>
            <span className="text-xs text-gray-500">
              {connected ? "Connected" : "Disconnected"}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 text-gray-400 hover:text-red-500"
            title="Logout"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 bg-gray-50 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <div
                onClick={() => setShowProfile(!showProfile)}
                className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white font-semibold cursor-pointer hover:opacity-80 transition overflow-hidden"
              >
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt="Avatar"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile.name || currentUser.email)[0].toUpperCase()
                )}
              </div>
              <div className="flex-1">
                <h2 className="font-semibold text-gray-800">
                  {profile.name || currentUser.email?.split("@")[0]}
                </h2>
                <div className="flex items-center gap-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      connected ? "bg-green-500" : "bg-red-500"
                    }`}
                  ></span>
                  <p className="text-xs text-gray-500">
                    {connected ? "Connected" : "Disconnected"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Profile Panel */}
          {showProfile && (
            <div className="p-4 bg-white border-b border-gray-200">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-gray-700">Profile</h3>
                {!editingProfile ? (
                  <button
                    onClick={openProfileEdit}
                    className="text-blue-500 text-sm hover:text-blue-600"
                  >
                    Edit
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setEditingProfile(false)}
                      className="text-gray-500 text-sm hover:text-gray-600"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={saveProfile}
                      className="text-blue-500 text-sm hover:text-blue-600"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>

              {editingProfile ? (
                <div className="space-y-3">
                  <div className="flex justify-center">
                    <label className="cursor-pointer">
                      <div className="w-20 h-20 rounded-full bg-blue-500 flex items-center justify-center text-white text-2xl font-semibold overflow-hidden hover:opacity-80 transition">
                        {profile.avatar ? (
                          <img
                            src={profile.avatar}
                            alt="Avatar"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (profile.name || currentUser.email)[0].toUpperCase()
                        )}
                      </div>
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                      />
                      <p className="text-xs text-center text-blue-500 mt-1">
                        Change photo
                      </p>
                    </label>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">Name</label>
                    <input
                      type="text"
                      value={profileForm.name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, name: e.target.value })
                      }
                      placeholder="Your name"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">About</label>
                    <input
                      type="text"
                      value={profileForm.about}
                      onChange={(e) =>
                        setProfileForm({
                          ...profileForm,
                          about: e.target.value,
                        })
                      }
                      placeholder="About you"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-center mb-3">
                    <div className="w-16 h-16 rounded-full bg-blue-500 flex items-center justify-center text-white text-xl font-semibold overflow-hidden">
                      {profile.avatar ? (
                        <img
                          src={profile.avatar}
                          alt="Avatar"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (profile.name || currentUser.email)[0].toUpperCase()
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Name</p>
                    <p className="text-sm text-gray-800">
                      {profile.name || "Not set"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">About</p>
                    <p className="text-sm text-gray-800">
                      {profile.about || "Not set"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Email</p>
                    <p className="text-sm text-gray-800">{currentUser.email}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* User List */}
          <div className="flex-1 overflow-y-auto">
            {users.length === 0 ? (
              <div className="p-4 text-center text-gray-500 text-sm">
                No other users yet
              </div>
            ) : (
              users.map((user) => {
                const lastMsg = (conversations[user._id] || []).slice(-1)[0];

                return (
                  <div
                    key={user._id}
                    onClick={() => setSelectedUser(user)}
                    className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition ${
                      selectedUser?._id === user._id ? "bg-blue-50" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Avatar */}
                      <div className="relative">
                        <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden">
                          {user.avatar ? (
                            <img
                              src={user.avatar}
                              alt="Avatar"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getDisplayName(user)[0].toUpperCase()
                          )}
                        </div>
                        <span
                          className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                            isUserOnline(user._id)
                              ? "bg-green-500"
                              : "bg-gray-400"
                          }`}
                        ></span>
                      </div>

                      {/* User Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-800 truncate">
                            {getDisplayName(user)}
                            {isUserBlocked(user._id) && (
                              <span className="text-xs text-red-500 ml-2">
                                Blocked
                              </span>
                            )}
                          </span>
                          {lastMsg && (
                            <span className="text-xs text-gray-400">
                              {new Date(lastMsg.time).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 truncate">
                          {typingUsers[user._id]
                            ? "typing..."
                            : lastMsg?.message || "Start a conversation"}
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
          {selectedUser ? (
            <>
              {/* Chat Header */}
              <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white font-semibold overflow-hidden">
                      {selectedUser.avatar ? (
                        <img
                          src={selectedUser.avatar}
                          alt="Avatar"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getDisplayName(selectedUser)[0].toUpperCase()
                      )}
                    </div>
                    <span
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        isUserOnline(selectedUser._id)
                          ? "bg-green-500"
                          : "bg-gray-400"
                      }`}
                    ></span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      {getDisplayName(selectedUser)}
                    </h3>
                    <p className="text-xs text-gray-500">
                      {typingUsers[selectedUser._id]
                        ? "typing..."
                        : isUserOnline(selectedUser._id)
                        ? "Online"
                        : "Offline"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => startCall("audio")}
                    className="p-2 hover:bg-gray-100 rounded-full text-gray-600"
                    title="Voice Call"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => startCall("video")}
                    className="p-2 hover:bg-gray-100 rounded-full text-gray-600"
                    title="Video Call"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                      />
                    </svg>
                  </button>
                  {/* Block/Unblock Button */}
                  <button
                    onClick={() =>
                      isUserBlocked(selectedUser._id)
                        ? handleUnblockUser(selectedUser._id)
                        : handleBlockUsers(selectedUser._id)
                    }
                    className={`p-2 rounded-full hover:bg-gray-100 ${
                      isUserBlocked(selectedUser._id)
                        ? "text-green-500"
                        : "text-red-500"
                    }`}
                    title={
                      isUserBlocked(selectedUser._id)
                        ? "Unblock User"
                        : "Block User"
                    }
                  >
                    {isUserBlocked(selectedUser._id) ? "🔓" : "🚫"}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div
                className="flex-1 overflow-y-auto p-4 bg-gray-50"
                onClick={() => setSelectedMessage(null)}
              >
                {getConversation().length === 0 ? (
                  <div className="h-full flex items-center justify-center text-gray-400">
                    No messages yet. Say hi!
                  </div>
                ) : (
                  getConversation().map((msg, i) => {
                    const isMine = msg.from.id === userId;
                    const isSelected = selectedMessage?.id === msg.id;

                    return (
                      <div
                        key={msg.id || i}
                        className={`flex mb-3 ${
                          isMine ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div className="relative group">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMessage(isSelected ? null : msg);
                            }}
                            className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl cursor-pointer ${
                              isMine
                                ? "bg-blue-500 text-white rounded-br-sm"
                                : "bg-white text-gray-800 rounded-bl-sm shadow-sm"
                            } ${isSelected ? "ring-2 ring-blue-300" : ""}`}
                          >
                            {/* Reply Display */}
                            {msg.replyToId && (
                              <div className={`mb-2 p-2 rounded-lg text-xs ${
                                isMine ? "bg-blue-400/50" : "bg-gray-100"
                              }`}>
                                <p className={`font-medium ${isMine ? "text-blue-100" : "text-gray-600"}`}>
                                  {msg.replyToSender}
                                </p>
                                <p className={`truncate ${isMine ? "text-blue-50" : "text-gray-500"}`}>
                                  {msg.replyToMessage}
                                </p>
                              </div>
                            )}
                            {/* File Attachment Display */}
                            {msg.fileUrl &&
                              (msg.fileType === "image" ? (
                                <img
                                  src={msg.fileUrl}
                                  alt={msg.fileName || "Image"}
                                  className="max-w-full rounded-lg mb-2 cursor-pointer hover:opacity-90"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    window.open(msg.fileUrl, "_blank");
                                  }}
                                />
                              ) : (
                                <a
                                  href={msg.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className={`flex items-center gap-2 p-2 rounded-lg mb-2 ${
                                    isMine
                                      ? "bg-blue-400 hover:bg-blue-300"
                                      : "bg-gray-100 hover:bg-gray-200"
                                  }`}
                                >
                                  <span>📎</span>
                                  <span className="text-sm truncate max-w-[150px]">
                                    {msg.fileName || "Download file"}
                                  </span>
                                </a>
                              ))}
                            {msg.message && (
                              <p className="break-words">{msg.message}</p>
                            )}
                            <div
                              className={`flex items-center gap-1 text-xs mt-1 ${
                                isMine ? "text-blue-100" : "text-gray-400"
                              }`}
                            >
                              <span>
                                {new Date(msg.time).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                                <MessageStatus status={msg.status} isMine={isMine}/>
                              </span>
                              {(msg.edited === true || msg.edited === 1) && (
                                <span className="italic">· edited</span>
                              )}
                            </div>
                          </div>

                          {/* Context Menu */}
                          {isSelected && (
                            <div
                              className={`absolute top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10 ${
                                isMine ? "right-0" : "left-0"
                              }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {/* Edit & Delete only for your own messages */}
                              {isMine && (
                                <>
                                  <button
                                    onClick={() => handleEditMessage(msg)}
                                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                                  >
                                    <span>✏️</span> Edit
                                  </button>
                                  <button
                                    onClick={() => handleDeleteMessage(msg)}
                                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 text-red-500 flex items-center gap-2"
                                  >
                                    <span>🗑️</span> Delete
                                  </button>
                                </>
                              )}
                              {/* Reply available for all messages */}
                              <button
                                onClick={() => handleReplyMessage(msg)}
                                className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100 flex items-center gap-2"
                              >
                                <span>↩️</span> Reply
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              {isUserBlocked(selectedUser._id) ? (
                <div className="p-4 bg-gray-100 border-t border-gray-200 text-center">
                  <p className="text-gray-500 mb-2">
                    You have blocked this user
                  </p>
                  <button
                    onClick={() => handleUnblockUser(selectedUser._id)}
                    className="text-blue-500 hover:text-blue-600 font-medium"
                  >
                    Unblock to send messages
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-white border-t border-gray-200">
                  {/* Edit Mode Banner */}
                  {editingMessage && (
                    <div className="flex items-center justify-between mb-2 px-3 py-2 bg-blue-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="text-blue-500">✏️</span>
                        <div>
                          <p className="text-xs text-blue-600 font-medium">
                            Editing message
                          </p>
                          <p className="text-sm text-gray-600 truncate max-w-xs">
                            {editingMessage.message}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={cancelEdit}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {/* Reply Banner */}
                  {replyingTo && (
                    <div className="flex items-center justify-between mb-2 px-3 py-2 bg-green-50 rounded-lg border-l-4 border-green-500">
                      <div className="flex items-center gap-2">
                        <span className="text-green-500">↩️</span>
                        <div>
                          <p className="text-xs text-green-600 font-medium">
                            Replying to {replyingTo.sender}
                          </p>
                          <p className="text-sm text-gray-600 truncate max-w-xs">
                            {replyingTo.message}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={cancleReply}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 relative">
                    {/* Emoji Picker */}
                    <div className="relative" ref={emojiPickerRef}>
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                        className={`p-2 hover:bg-gray-100 rounded-full transition ${
                          showEmojiPicker
                            ? "text-blue-500 bg-gray-100"
                            : "text-gray-500 hover:text-gray-700"
                        }`}
                        title="Emoji"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-6 w-6"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                      </button>

                      {showEmojiPicker && (
                        <div className="absolute bottom-12 left-0 z-50">
                          <EmojiPicker
                            onEmojiClick={onEmojiClick}
                            width={320}
                            height={400}
                            searchDisabled={false}
                            skinTonesDisabled
                            previewConfig={{ showPreview: false }}
                          />
                        </div>
                      )}
                    </div>

                    <label
                      className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition cursor-pointer"
                      title="Attach file"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-6 w-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                        />
                      </svg>
                      <input
                        type="file"
                        className="hidden"
                        onChange={handleFileSelect}
                        accept="image/*, .pdf, .doc, .docx"
                      />
                    </label>

                    {selectedFile && (
                      <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full">
                        <span className="text-sm text-gray-600 truncate max-w-[100px]">
                          {selectedFile.name}
                        </span>
                        <button
                          onClick={() => setSelectedFile(null)}
                          className="text-gray-400 hover:text-red-500"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    <input
                      type="text"
                      value={editingMessage ? editText : text}
                      onChange={
                        editingMessage
                          ? (e) => setEditText(e.target.value)
                          : handleTyping
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          editingMessage ? submitEdit() : sendMessage();
                        }
                        if (e.key === "Escape" && editingMessage) {
                          cancelEdit();
                        }
                      }}
                      placeholder={
                        editingMessage
                          ? "Edit your message..."
                          : "Type a message..."
                      }
                      className="flex-1 px-4 py-3 bg-gray-100 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <button
                      onClick={editingMessage ? submitEdit : sendMessage}
                      disabled={
                        editingMessage
                          ? !editText.trim()
                          : !text.trim() && !selectedFile
                      }
                      className={`p-3 text-white rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition ${
                        editingMessage
                          ? "bg-green-500 hover:bg-green-600"
                          : "bg-blue-500 hover:bg-blue-600"
                      }`}
                    >
                      {editingMessage ? (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-5 w-5"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-5 w-5"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-gray-50">
              <div className="text-center text-gray-400">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-16 w-16 mx-auto mb-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1}
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
                <p className="text-lg">Select a user to start chatting</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {activeCall && (
        <VideoCall
          ws={getSocket()}
          remoteUser={activeCall.remoteUser}
          callType={activeCall.callType}
          isIncoming={activeCall.isIncoming}
          incomingOffer={activeCall.incomingOffer}
          onEnd={handleEndCall}
        />
      )}

      {incomingCall && !activeCall && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 text-center">
            <div className="w-20 h-20 bg-blue-500 rounded-full flex items-center justify-center text-white text-3xl mx-auto mb-4">
              {incomingCall.from.email[0].toUpperCase()}
            </div>
            <h3 className="text-xl font-semibold mb-2">
              {incomingCall.from.email.split("@")[0]}
            </h3>
            <p className="text-gray-500 mb-6">
              Incoming {incomingCall.callType} call...
            </p>
            <div className="flex gap-4 justify-center">
              <button
                onClick={handleRejectCall}
                className="w-14 h-14 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center text-white"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6 rotate-135"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
              </button>
              <button
                onClick={handleAcceptCall}
                className="w-14 h-14 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center text-white"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
