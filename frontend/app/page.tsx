"use client";
import { useState, useEffect } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  
  // --- STATE ---
  const [token, setToken] = useState("");
  const [user, setUser] = useState("Student");
  const [role, setRole] = useState("student"); 
  const [mode, setMode] = useState("lost"); // 'lost', 'found', 'dashboard', 'admin'
  const [adminTab, setAdminTab] = useState("items"); 

  const [loading, setLoading] = useState(false);
  const locations = ["Library", "Canteen", "Lab", "Hostel", "Sports Ground"];

  // --- FORM DATA STATES ---
  const [searchMethod, setSearchMethod] = useState<"photo" | "text">("photo");
  const [searchFiles, setSearchFiles] = useState<FileList | null>(null);
  const [searchText, setSearchText] = useState(""); 
  const [searchLocation, setSearchLocation] = useState(locations[0]);
  
  const [foundName, setFoundName] = useState("");
  const [foundLocation, setFoundLocation] = useState(locations[0]);
  const [contact, setContact] = useState("");
  const [foundFiles, setFoundFiles] = useState<FileList | null>(null);

  // --- FETCHED DATA ---
  const [searchResults, setSearchResults] = useState<any>(null);
  const [myItems, setMyItems] = useState<any[]>([]);
  const [recentFound, setRecentFound] = useState<any[]>([]);
  const [adminStats, setAdminStats] = useState<any>(null);
  const [allItems, setAllItems] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);

  // --- INITIAL CHECK ---
  useEffect(() => {
    if (typeof window !== 'undefined') {
        const t = localStorage.getItem("token");
        const r = localStorage.getItem("role") || "student";
        if (!t) router.push("/login");
        else { 
            setToken(t); 
            setUser(localStorage.getItem("user") || "Student");
            setRole(r);
        }
    }
  }, [router]);

  // --- DATA FETCHING LOOP ---
  useEffect(() => {
    if (!token) return;
    if (mode === "lost") fetchRecentFound();
    if (mode === "dashboard") fetchMyItems();
    if (mode === "admin") { 
        fetchAdminStats(); 
        if(adminTab === "items") fetchAllItems();
        if(adminTab === "users") fetchAllUsers();
    }
  }, [mode, adminTab, token]);

  // --- API FUNCTIONS ---
  const fetchRecentFound = async () => {
    try {
      const res = await axios.get("http://127.0.0.1:8000/recent-found", { headers: { Authorization: `Bearer ${token}` } });
      setRecentFound(res.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchMyItems = async () => {
    try {
      const res = await axios.get("http://127.0.0.1:8000/my-items", { headers: { Authorization: `Bearer ${token}` } });
      setMyItems(res.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchAdminStats = async () => {
    try {
        const res = await axios.get("http://127.0.0.1:8000/admin/stats", { headers: { Authorization: `Bearer ${token}` } });
        setAdminStats(res.data);
    } catch (e) { console.error("Admin access denied"); }
  };
  
  const fetchAllItems = async () => {
    try {
        const res = await axios.get("http://127.0.0.1:8000/admin/all-items", { headers: { Authorization: `Bearer ${token}` } });
        setAllItems(res.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchAllUsers = async () => {
    try {
        const res = await axios.get("http://127.0.0.1:8000/admin/users", { headers: { Authorization: `Bearer ${token}` } });
        setAllUsers(res.data || []);
    } catch (e) { console.error(e); }
  };

  // --- USER ACTIONS ---
  const handleSearch = async () => {
    setLoading(true);
    const formData = new FormData();
    
    if (searchMethod === "photo") {
        if (!searchFiles || searchFiles.length === 0) { setLoading(false); return alert("Please upload an image!"); }
        for (let i = 0; i < searchFiles.length; i++) { formData.append("files", searchFiles[i]); }
    } else {
        if (!searchText.trim()) { setLoading(false); return alert("Please describe the item!"); }
        formData.append("description", searchText);
    }

    try {
      const res = await axios.post(`http://127.0.0.1:8000/upload?location=${searchLocation}`, formData, { headers: { Authorization: `Bearer ${token}` } });
      setSearchResults(res.data);
    } catch (e) { alert("Server Error. Check Backend console."); }
    setLoading(false);
  };

  const handleReport = async () => {
    setLoading(true);
    const formData = new FormData();
    formData.append("name", foundName);
    formData.append("location", foundLocation);
    formData.append("contact", contact);
    if (foundFiles) { for (let i = 0; i < foundFiles.length; i++) { formData.append("files", foundFiles[i]); } }

    try {
      await axios.post("http://127.0.0.1:8000/add-item", formData, { headers: { Authorization: `Bearer ${token}` } });
      alert("Report Saved Successfully!"); 
      setFoundName(""); setFoundFiles(null); setContact(""); fetchRecentFound();
    } catch (e) { alert("Failed to save."); }
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure?")) return;
    await axios.delete(`http://127.0.0.1:8000/items/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchMyItems(); 
  };

  const handleResolve = async (id: string) => {
    await axios.put(`http://127.0.0.1:8000/items/${id}/resolve`, {}, { headers: { Authorization: `Bearer ${token}` } });
    fetchMyItems(); 
  };

  const adminDeleteItem = async (id: string) => {
    if(!confirm("Admin: Delete item?")) return;
    await axios.delete(`http://127.0.0.1:8000/admin/items/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchAllItems(); fetchAdminStats();
  };

  const adminDeleteUser = async (id: string) => {
    if(!confirm("Admin: Delete User?")) return;
    await axios.delete(`http://127.0.0.1:8000/admin/users/${id}`, { headers: { Authorization: `Bearer ${token}` } });
    fetchAllUsers(); fetchAdminStats();
  };

  if (!token) return null;

  // --- STYLES ---
  const tabBase = "flex-1 py-3 px-4 font-bold rounded-lg transition-all text-sm";
  const inputClass = "w-full p-3 border border-slate-200 rounded-lg outline-none focus:border-blue-500 bg-slate-50";

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      
      {/* NAVBAR */}
      <nav className="bg-slate-900 text-white p-4 sticky top-0 z-50 shadow-md">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
            <div className="flex items-center gap-2 font-bold text-xl">🎓 Campus AI</div>
            <button onClick={() => {localStorage.clear(); router.push("/login")}} className="text-xs bg-slate-700 hover:bg-slate-600 px-3 py-1.5 rounded transition font-bold">Logout</button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto p-6">
        
        {/* TABS */}
        <div className="flex bg-white p-1 rounded-xl shadow-sm mb-6 border border-slate-200 gap-1">
          <button onClick={() => setMode("lost")} className={`${tabBase} ${mode === "lost" ? "bg-blue-600 text-white" : "text-slate-500"}`}>🔍 Lost</button>
          <button onClick={() => setMode("found")} className={`${tabBase} ${mode === "found" ? "bg-green-600 text-white" : "text-slate-500"}`}>📢 Found</button>
          <button onClick={() => setMode("dashboard")} className={`${tabBase} ${mode === "dashboard" ? "bg-purple-600 text-white" : "text-slate-500"}`}>👤 Activity</button>
          {role === 'admin' && <button onClick={() => setMode("admin")} className={`${tabBase} ${mode === "admin" ? "bg-red-600 text-white" : "text-slate-500"}`}>👮‍♂️ Admin</button>}
        </div>

        {/* --- 1. LOST MODE --- */}
        {mode === "lost" && (
            <div className="animate-fade">
                <div className="bg-white p-6 rounded-xl shadow border border-blue-100 mb-8">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold text-slate-800">Search for Lost Item</h2>
                        <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-bold">
                            <button onClick={() => setSearchMethod("photo")} className={`px-3 py-1 rounded transition ${searchMethod === "photo" ? "bg-white shadow text-blue-600" : "text-slate-500"}`}>📸 Photo</button>
                            <button onClick={() => setSearchMethod("text")} className={`px-3 py-1 rounded transition ${searchMethod === "text" ? "bg-white shadow text-blue-600" : "text-slate-500"}`}>📝 Text</button>
                        </div>
                    </div>
                    
                    <div className="flex flex-col md:flex-row gap-4 mb-4">
                        <div className="flex-1">
                            <label className="text-xs font-bold text-gray-500 uppercase ml-1">Location</label>
                            <select value={searchLocation || ""} onChange={e => setSearchLocation(e.target.value)} className={inputClass}>
                                {locations.map(l => <option key={l} value={l}>{l}</option>)}
                            </select>
                        </div>
                        <div className="flex-[2]">
                            <label className="text-xs font-bold text-gray-500 uppercase ml-1">
                                {searchMethod === "photo" ? "Upload Reference" : "Describe Item"}
                            </label>
                            {/* SAFETY FIX: SEPARATE INPUTS TO PREVENT REACT ERROR */}
                            {searchMethod === "photo" ? (
                                <input key="file-input" type="file" multiple onChange={e => setSearchFiles(e.target.files)} className={`${inputClass} pt-2`} />
                            ) : (
                                <input key="text-input" placeholder="e.g. Black Leather Wallet" value={searchText || ""} onChange={e => setSearchText(e.target.value)} className={inputClass} />
                            )}
                        </div>
                    </div>
                    <button onClick={handleSearch} disabled={loading} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-lg shadow-blue-100 transition">{loading ? "Scanning..." : "Search Database"}</button>
                    
                    {/* RESULTS */}
                    {searchResults && (
                        <div className="mt-8 border-t pt-6">
                            <h3 className="font-bold text-lg mb-4">Results</h3>
                            {searchResults.detected_tags && (
                                <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-lg mb-6">
                                    <p className="text-xs font-bold text-indigo-800 uppercase">AI Tags:</p>
                                    <div className="flex flex-wrap gap-1 mt-1">{searchResults.detected_tags.map((tag: string) => <span key={tag} className="bg-white text-indigo-600 text-xs px-2 py-1 rounded border border-indigo-100 font-mono">{tag}</span>)}</div>
                                </div>
                            )}
                            <div className="grid gap-4 md:grid-cols-2">
                                {searchResults.matches?.map((m: any) => (
                                    <div key={m.id} className="bg-white p-4 rounded-xl flex gap-4 border border-slate-200 shadow-sm">
                                        <div className="w-24">
                                            {m.image_urls?.[0] ? <img src={m.image_urls[0]} className="w-24 h-24 rounded-lg object-cover bg-gray-100" /> : <div className="w-24 h-24 bg-gray-100 rounded-lg flex items-center justify-center">📦</div>}
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-slate-900">{m.name}</h4>
                                            <p className="text-sm text-green-600 font-bold">📞 {m.contact}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* RECENTLY FOUND */}
                <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                    <h3 className="font-bold text-lg text-slate-800 mb-4">Recently Found</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {recentFound.map((item) => (
                            <div key={item.id} className="group bg-slate-50 border rounded-lg p-2 hover:shadow-md transition">
                                <div className="aspect-square bg-gray-200 rounded-md overflow-hidden mb-2 relative">
                                    {item.image_urls?.[0] ? <img src={item.image_urls[0]} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center">📦</div>}
                                    <div className="absolute bottom-0 w-full bg-black/50 text-white text-[10px] p-1 text-center">{item.date}</div>
                                </div>
                                <h4 className="font-bold text-xs truncate">{item.name}</h4>
                                <p className="text-[10px] text-green-600 font-bold truncate">📞 {item.contact}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )}

        {/* --- 2. FOUND MODE --- */}
        {mode === "found" && (
            <div className="bg-white p-6 rounded-xl shadow border border-green-100 animate-fade">
                <h2 className="text-xl font-bold mb-4 text-slate-800">Report Found Item</h2>
                <div className="space-y-4 max-w-lg">
                    <div><label className="text-xs font-bold text-gray-500 uppercase ml-1">Photos</label><input type="file" multiple onChange={e => setFoundFiles(e.target.files)} className={`${inputClass} pt-2`} /></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase ml-1">Item Name</label><input value={foundName || ""} onChange={e => setFoundName(e.target.value)} className={inputClass} /></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase ml-1">Location</label><select value={foundLocation || ""} onChange={e => setFoundLocation(e.target.value)} className={inputClass}>{locations.map(l => <option key={l} value={l}>{l}</option>)}</select></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase ml-1">Contact</label><input value={contact || ""} onChange={e => setContact(e.target.value)} className={inputClass} /></div>
                    <button onClick={handleReport} disabled={loading} className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg shadow-lg shadow-green-100 mt-2">{loading ? "Uploading..." : "Submit Report"}</button>
                </div>
            </div>
        )}

        {/* --- 3. DASHBOARD --- */}
        {mode === "dashboard" && (
            <div className="grid gap-4 animate-fade">
                <h2 className="text-xl font-bold text-slate-800 mb-2">My Items</h2>
                {myItems.map(item => (
                    <div key={item.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex justify-between items-center">
                        <div className="flex gap-4 items-center">
                            {item.image_urls?.[0] ? <img src={item.image_urls[0]} className="w-16 h-16 rounded-lg object-cover" /> : <div className="w-16 h-16 bg-gray-100 rounded flex items-center justify-center">📦</div>}
                            <div>
                                <h4 className="font-bold text-slate-900">{item.name}</h4>
                                <span className="text-xs bg-gray-200 px-2 py-1 rounded">{item.status}</span>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            {item.status === 'active' && <button onClick={() => handleResolve(item.id)} className="text-blue-600 text-sm font-bold">Returned</button>}
                            <button onClick={() => handleDelete(item.id)} className="text-red-500 text-sm font-bold">Delete</button>
                        </div>
                    </div>
                ))}
            </div>
        )}

        {/* --- 4. ADMIN MODE --- */}
        {mode === "admin" && (
            <div className="animate-fade">
                <div className="flex gap-4 mb-4 border-b pb-2">
                    <button onClick={() => setAdminTab("items")} className={`px-4 py-2 font-bold ${adminTab==="items"?"text-blue-600 border-b-2 border-blue-600":"text-gray-400"}`}>📦 Items</button>
                    <button onClick={() => setAdminTab("users")} className={`px-4 py-2 font-bold ${adminTab==="users"?"text-blue-600 border-b-2 border-blue-600":"text-gray-400"}`}>👥 Users</button>
                </div>

                {adminTab === "items" && (
                    <div className="bg-white rounded-xl shadow overflow-hidden border border-slate-200">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs border-b"><tr><th className="p-4">Item</th><th className="p-4">Action</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {allItems.map(i => (
                                    <tr key={i.id}>
                                        <td className="p-4 font-bold flex items-center gap-3">
                                            {i.image_urls?.[0] && <img src={i.image_urls[0]} className="w-8 h-8 rounded bg-gray-200 object-cover" />}
                                            {i.name}
                                        </td>
                                        <td className="p-4"><button onClick={() => adminDeleteItem(i.id)} className="text-red-600 font-bold text-xs">Delete</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {adminTab === "users" && (
                     <div className="bg-white rounded-xl shadow overflow-hidden border border-slate-200">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs border-b"><tr><th className="p-4">User</th><th className="p-4">Action</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {allUsers.map(u => (
                                    <tr key={u.id}>
                                        <td className="p-4 font-bold">{u.username} ({u.role})</td>
                                        <td className="p-4">{u.role !== 'admin' && <button onClick={() => adminDeleteUser(u.id)} className="text-red-600 font-bold text-xs">Delete</button>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        )}

      </main>
    </div>
  );
}