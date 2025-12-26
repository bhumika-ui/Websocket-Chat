import { useState } from "react";
import Login from "./components/Login.jsx";
import Register from "./components/Register.jsx";
import Chat from "./components/Chat.jsx";

function App() {
  const [user, setUser] = useState(null);
  const [showRegister, setShowRegister] = useState(false);

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-300 via-purple-300 to-pink-300 flex items-center justify-center p-4">
        {showRegister ? (
          <div className="text-center">
            <Register onRegistered={() => setShowRegister(false)} />
            <p className="mt-0 text-white text-center">
              Already have an account?
              <button
                onClick={() => setShowRegister(false)}
                className="ml-2 text-white font-semibold underline hover:text-gray-100 transition"
              >
                Login
              </button>
            </p>
          </div>
        ) : (
          <div className="text-center">
            <Login onLoggedIn={(u) => setUser(u)} />
            <p className="mt-0 text-white text-center">
              Don't have an account?
              <button
                onClick={() => setShowRegister(true)}
                className="ml-2 text-white font-semibold underline hover:text-gray-100 transition"
              >
                Register
              </button>
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <Chat onLogout={() => setUser(null)} user={user} />
    </div>
  );
}

export default App;
