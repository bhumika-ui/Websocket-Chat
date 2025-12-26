import React, { useState } from "react";
import { register } from "../api";

export default function Register({ onRegistered }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await register(email, password);
      setMsg("Registered. You can now login.");
      onRegistered && onRegistered();
    } catch (err) {
      setMsg(err.response?.data?.message || err.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="bg-white shadow-xl rounded-2xl p-10 max-w-md w-full border border-gray-200">
        <h3 className="text-3xl font-bold mb-6 text-gray-800 text-center">
          Create Account
        </h3>

        {msg && (
          <div className="mb-4 p-3 text-sm text-white bg-blue-500 rounded-md text-center shadow-sm">
            {msg}
          </div>
        )}

        <form onSubmit={submit} className="space-y-5">
          <input
            className="w-full px-4 py-3 border border-gray-300 rounded-xl 
                       focus:ring-2 focus:ring-indigo-300 focus:outline-none 
                       text-gray-700 shadow-sm transition"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            className="w-full px-4 py-3 border border-gray-300 rounded-xl 
                       focus:ring-2 focus:ring-indigo-300 focus:outline-none 
                       text-gray-700 shadow-sm transition"
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button
            className="w-full bg-indigo-600 hover:bg-indigo-700 
                       text-white py-3 rounded-xl font-semibold text-lg 
                       shadow-md transform hover:scale-[1.02] transition"
          >
            Register
          </button>
        </form>
      </div>
    </div>
  );
}
