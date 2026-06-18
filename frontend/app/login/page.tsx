"use client";
import { useState } from "react";
import axios from "axios";

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  
  // States
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  
  // Extra fields for Register
  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setLoading(true);
    setError("");
    try {
      const formData = new URLSearchParams();
      formData.append('username', username);
      formData.append('password', password);

      const res = await axios.post("http://127.0.0.1:8000/token", formData);
      
      if (res.data.access_token) {
        localStorage.setItem("token", res.data.access_token);
        localStorage.setItem("user", res.data.student_name);
        localStorage.setItem("role", res.data.role); 
        window.location.href = "/";
      }
    } catch (err: any) { // <-- Added ': any' to fix TypeScript error
      setError("Invalid Username or Password");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    // 1. Check ALL fields so we don't send empty data to the backend
    if (!username || !password || !fullName || !studentId) {
        setError("Please fill in all details.");
        return;
    }

    setLoading(true);
    setError("");
    
    try {
        await axios.post("http://127.0.0.1:8000/register", {
            username: username, 
            password: password, 
            full_name: fullName, 
            student_id: studentId
        });
        
        alert("Registration Successful! Please Login.");
        setIsLogin(true); // Switch back to login mode
        
    } catch(err: any) { // <-- Added ': any' to fix TypeScript error
        // 2. Dynamic error handling to show EXACTLY what is wrong
        if (err.response && err.response.status === 422) {
            setError("Validation Error: Check your inputs.");
            console.error("Pydantic Error Details:", err.response.data);
        } else if (err.response && err.response.data && err.response.data.detail) {
            setError(err.response.data.detail); 
        } else {
            setError("Server connection failed. Is the backend running?");
        }
    } finally {
        setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4 font-sans">
        <div className="bg-white p-10 rounded-2xl shadow-2xl w-full max-w-md">
            
            <div className="text-center mb-8">
                <h1 className="text-3xl font-extrabold text-slate-800">
                    {isLogin ? "Welcome Back" : "Join Campus AI"}
                </h1>
                <p className="text-slate-500 text-sm mt-2">
                    {isLogin ? "Login to Portal" : "Create your student account"}
                </p>
            </div>

            {error && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm font-bold text-center mb-6 border border-red-200">⚠️ {error}</div>}

            <div className="space-y-4">
                
                {/* 🟢 SHOW THESE ONLY IF REGISTERING */}
                {!isLogin && (
                    <>
                        <input 
                            className="w-full p-4 border rounded-xl bg-slate-50 text-slate-900 placeholder-slate-600 outline-none focus:border-blue-500" 
                            placeholder="Full Name (e.g. Rahul Sharma)" 
                            onChange={e => setFullName(e.target.value)} 
                        />
                        <input 
                            className="w-full p-4 border rounded-xl bg-slate-50 text-slate-900 placeholder-slate-600 outline-none focus:border-blue-500" 
                            placeholder="Student ID (e.g. CS-001)" 
                            onChange={e => setStudentId(e.target.value)} 
                        />
                    </>
                )}

                {/* ALWAYS SHOW THESE */}
                <input 
                    className="w-full p-4 border rounded-xl bg-slate-50 text-slate-900 placeholder-slate-400 outline-none focus:border-blue-500" 
                    placeholder="Username" 
                    onChange={e => setUsername(e.target.value)} 
                />
                <input 
                    type="password" 
                    className="w-full p-4 border rounded-xl bg-slate-50 text-slate-900 placeholder-slate-400 outline-none focus:border-blue-500" 
                    placeholder="Password" 
                    onChange={e => setPassword(e.target.value)} 
                />
            </div>
            
            <button onClick={isLogin ? handleLogin : handleRegister} disabled={loading} className="w-full py-4 mt-8 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 transition-all shadow-lg">
                {loading ? "Processing..." : (isLogin ? "Login" : "Create Account")}
            </button>
            
            <p className="mt-6 text-center text-slate-500 text-sm cursor-pointer hover:text-blue-600 font-semibold" onClick={() => {setIsLogin(!isLogin); setError("");}}>
                {isLogin ? "New here? Create an Account" : "Already have an account? Login"}
            </p>
        </div>
    </div>
  );
}