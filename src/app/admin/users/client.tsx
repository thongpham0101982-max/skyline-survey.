"use client"
import { confirmDialog } from "@/lib/confirmDialog";
import { notify } from "@/lib/notify";
import { useState, useEffect } from "react"
import { Plus, Edit2, Trash2, CheckCircle2, X, Filter, Search, RefreshCw, Lock, Unlock, ShieldAlert, BookOpen } from "lucide-react"

const cleanStr = (s) => 
  (s || "")
   .toLowerCase()
   .normalize("NFD")
   .replace(/[\u0300-\u036f]/g, "")
   .replace(/đ/g, "d")
   .replace(/Đ/g, "d");
import { createUser, updateUser, deleteUser, deleteUsers, changeUserRoles, toggleUserStatus, bulkUpdateUserStatus } from "./actions"

export function UsersClient({ initialUsers, roles, campuses = [], subjects = [], isCampusLocked = false, defaultCampusId = null }: any) {
  const [users, setUsers] = useState(initialUsers || []);
  const [editingId, setEditingId] = useState("");
  const [formData, setFormData] = useState({ employeeCode: "", fullName: "", password: "", roleCode: "ADMIN", campusIds: [] as string[], subjectIds: [] as string[] });
  const [subjectSearch, setSubjectSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [filterRole, setFilterRole] = useState("ALL");
  const [filterCampus, setFilterCampus] = useState("ALL");
  const [filterSubject, setFilterSubject] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [bulkStatusAction, setBulkStatusAction] = useState<"ACTIVE" | "LOCKED" | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const handleReset = () => {
    setFilterRole("ALL");
    setFilterCampus("ALL");
    setFilterSubject("ALL");
    setFilterStatus("ALL");
    setSearch("");
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [filterRole, filterCampus, filterSubject, filterStatus, search]);

  const handleToggleStatus = async (id: string, targetStatus: "ACTIVE" | "LOCKED", name: string) => {
    const actionLabel = targetStatus === "LOCKED" ? "KHÓA" : "MỞ KHÓA";
    if (!(await confirmDialog(`Bạn có chắc chắn muốn ${actionLabel} tài khoản của ${name}?`))) return;
    setTogglingId(id);
    try {
      const res = await toggleUserStatus(id, targetStatus);
      if (res.success) {
        setUsers(users.map((u: any) => u.id === id ? { ...u, status: targetStatus } : u));
      } else {
        notify("Lỗi: " + (res.error || "Không thể cập nhật trạng thái"));
      }
    } catch (err: any) {
      console.error(err);
      notify("Lỗi kết nối hoặc xử lý: " + (err?.message || "Vui lòng thử lại"));
    } finally {
      setTogglingId(null);
    }
  }

  const handleBulkStatus = async (targetStatus: "ACTIVE" | "LOCKED") => {
    const actionLabel = targetStatus === "LOCKED" ? "KHÓA" : "MỞ KHÓA";
    if (!(await confirmDialog(`Bạn có chắc chắn muốn ${actionLabel} ${selectedIds.length} tài khoản đang chọn?`))) return;
    setBulkStatusAction(targetStatus);
    try {
      const res = await bulkUpdateUserStatus(selectedIds, targetStatus);
      if (res.success) {
        setUsers(users.map((u: any) => selectedIds.includes(u.id) ? { ...u, status: targetStatus } : u));
        notify(`Đã ${actionLabel.toLowerCase()} thành công ${selectedIds.length} tài khoản!`);
      } else {
        notify("Lỗi: " + (res.error || "Không thể cập nhật trạng thái hàng loạt"));
      }
    } catch (err: any) {
      console.error(err);
      notify("Lỗi kết nối hoặc xử lý: " + (err?.message || "Vui lòng thử lại"));
    } finally {
      setBulkStatusAction(null);
    }
  }

  const handleMoveGroup = async (newRoleCode: string) => {
    const roleName = roles.find((r: any) => r.code === newRoleCode)?.name || newRoleCode;
    if (!(await confirmDialog(`Bạn có chắc chắn muốn chuyển ${selectedIds.length} tài khoản sang Nhóm: ${roleName}?`))) return;
    setMoving(true);
    const res = await changeUserRoles(selectedIds, newRoleCode);
    if (res.success) {
      notify("Đã chuyển nhóm tài khoản thành công!");
      window.location.reload();
    } else {
      notify("Lỗi: " + (res.error || "Không thể chuyển"));
    }
    setMoving(false);
  }

  const startEdit = (u?: any) => {
    setSubjectSearch("");
    if (u) {
      setEditingId(u.id);
      setFormData({
        employeeCode: u.email,
        fullName: u.fullName,
        password: "",
        roleCode: u.role || "ADMIN",
        campusIds: u.campusIds || [],
        subjectIds: u.subjectIds || []
      });
    } else {
      setEditingId("new");
      setFormData({
        employeeCode: "",
        fullName: "",
        password: "",
        roleCode: filterRole !== "ALL" ? filterRole : (roles[0]?.code || "ADMIN"),
        campusIds: defaultCampusId ? [defaultCampusId] : [],
        subjectIds: []
      });
    }
  }

  const toggleCampus = (id: string) => {
    const current = formData.campusIds || [];
    if (current.includes(id)) setFormData({ ...formData, campusIds: current.filter(x => x !== id) });
    else setFormData({ ...formData, campusIds: [...current, id] });
  }

  const toggleSubject = (id: string) => {
    const current = formData.subjectIds || [];
    if (current.includes(id)) setFormData({ ...formData, subjectIds: current.filter(x => x !== id) });
    else setFormData({ ...formData, subjectIds: [...current, id] });
  }

  const cancelEdit = () => {
    setEditingId("");
  }

  const handleSave = async () => {
    if (!formData.employeeCode || !formData.fullName) return notify("Vui lòng điền đủ Mã NV và Họ tên!");
    if (editingId === "new" && !formData.password) return notify("Vui lòng đặt Mật khẩu cho tài khoản mới!");
    
    setLoading(true);
    let res;
    if (editingId === "new") res = await createUser(formData);
    else res = await updateUser(editingId, formData);
    
    if (res.success) window.location.reload();
    else notify("Lỗi: " + res.error);
    setLoading(false);
  }

  const handleDelete = async (id: string, name: string) => {
    if (!(await confirmDialog(`Xóa tài khoản của ${name}?`))) return;
    const res = await deleteUser(id);
    if (res.success) {
       setUsers(users.filter((u:any) => u.id !== id));
       setSelectedIds(selectedIds.filter(x => x !== id));
    }
    else notify("Lỗi: " + res.error);
  }

  const handleDeleteMultiple = async () => {
    if (!(await confirmDialog(`Bạn có chắc chắn muốn xóa ${selectedIds.length} tài khoản này không?`))) return;
    setDeleting(true);
    const res = await deleteUsers(selectedIds);
    if (res.success) {
      window.location.reload();
    } else {
      notify("Lỗi: " + (res.error || "Không thể xóa"));
    }
    setDeleting(false);
  }

  const displayedUsers = users.filter((u: any) => {
    const roleMatch = filterRole === "ALL" || u.role === filterRole;
    if (!roleMatch) return false;

    if (filterStatus !== "ALL") {
      const uStatus = u.status || "ACTIVE";
      if (uStatus !== filterStatus) return false;
    }
    
    if (filterCampus !== "ALL") {
       if (!u.campusIds || u.campusIds.length === 0) return false;
       if (!u.campusIds.includes(filterCampus)) return false;
    }

    if (filterSubject !== "ALL") {
      const combinedSubIds = [...(u.subjectIds || []), ...(u.autoSubjectIds || [])];
      if (!combinedSubIds.includes(filterSubject)) return false;
    }

    if (search) {
      const q = cleanStr(search);
      const fullNameClean = cleanStr(u.fullName || "");
      const emailClean = cleanStr(u.email || "");
      if (!fullNameClean.includes(q) && !emailClean.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const totalPages = Math.ceil(displayedUsers.length / pageSize);
  const paginatedUsers = displayedUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="space-y-4">
      {/* Advanced Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-800 font-extrabold text-sm tracking-tight">
            <Filter className="w-4 h-4 text-[#48BFE3]" />
            Bộ lọc & Tìm kiếm nhanh
          </div>
          {(filterRole !== "ALL" || filterCampus !== "ALL" || filterSubject !== "ALL" || filterStatus !== "ALL" || search) && (
            <button 
              onClick={handleReset} 
              className="text-xs font-bold text-slate-500 hover:text-[#48BFE3] transition-colors flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Xóa bộ lọc
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm Họ tên, Mã NV..."
              className="w-full pl-9 pr-8 py-2.5 rounded-xl text-sm border border-slate-200 focus:ring-2 focus:ring-[#48BFE3]/20 focus:border-[#48BFE3] outline-none transition-all font-semibold bg-slate-50/50 hover:bg-slate-50/85 focus:bg-white"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Role Dropdown */}
          <div className="relative">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:border-[#48BFE3] focus:ring-2 focus:ring-[#48BFE3]/10 outline-none bg-slate-50/50 hover:bg-slate-50/85 focus:bg-white transition-all font-bold cursor-pointer text-slate-700"
            >
              <option value="ALL">-- Tất cả Nhóm quyền --</option>
              {roles.map((r: any) => (
                <option key={r.code} value={r.code}>{r.name}</option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="relative">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:border-[#48BFE3] focus:ring-2 focus:ring-[#48BFE3]/10 outline-none bg-slate-50/50 hover:bg-slate-50/85 focus:bg-white transition-all font-bold cursor-pointer text-slate-700"
            >
              <option value="ALL">-- Tất cả Trạng thái --</option>
              <option value="ACTIVE">🟢 Đang hoạt động (ACTIVE)</option>
              <option value="LOCKED">🔴 Đã khóa (LOCKED)</option>
            </select>
          </div>

          {/* Campus Dropdown */}
          {!isCampusLocked && (
            <div className="relative">
              <select
                value={filterCampus}
                onChange={(e) => setFilterCampus(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:border-[#48BFE3] focus:ring-2 focus:ring-[#48BFE3]/10 outline-none bg-slate-50/50 hover:bg-slate-50/85 focus:bg-white transition-all font-bold cursor-pointer text-slate-700"
              >
                <option value="ALL">-- Tất cả Cơ sở --</option>
                {campuses.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.campusName}</option>
                ))}
              </select>
            </div>
          )}

          {/* Subject Dropdown */}
          <div className="relative">
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm focus:border-[#48BFE3] focus:ring-2 focus:ring-[#48BFE3]/10 outline-none bg-slate-50/50 hover:bg-slate-50/85 focus:bg-white transition-all font-bold cursor-pointer text-slate-700"
            >
              <option value="ALL">-- Tất cả Môn học --</option>
              {subjects.map((s: any) => (
                <option key={s.id} value={s.id}>{s.subjectName} ({s.subjectCode})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Filter Badges */}
        {(filterRole !== "ALL" || filterCampus !== "ALL" || filterStatus !== "ALL" || search) && (
          <div className="flex items-center gap-2 flex-wrap pt-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Đang lọc:</span>
            {filterRole !== "ALL" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#48BFE3]/10 text-[#48BFE3] border border-[#48BFE3]/20">
                Nhóm: {roles.find((r: any) => r.code === filterRole)?.name}
                <button onClick={() => setFilterRole("ALL")} className="hover:text-red-500 ml-0.5"><X className="w-3.5 h-3.5" /></button>
              </span>
            )}
            {filterStatus !== "ALL" && (
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${filterStatus === 'LOCKED' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                Trạng thái: {filterStatus === 'LOCKED' ? 'Đã khóa' : 'Đang hoạt động'}
                <button onClick={() => setFilterStatus("ALL")} className="hover:text-red-500 ml-0.5"><X className="w-3.5 h-3.5" /></button>
              </span>
            )}
            {filterCampus !== "ALL" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-250">
                Cơ sở: {campuses.find((c: any) => c.id === filterCampus)?.campusName}
                <button onClick={() => setFilterCampus("ALL")} className="hover:text-red-500 ml-0.5"><X className="w-3.5 h-3.5" /></button>
              </span>
            )}
            {search && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-250">
                Từ khoá: "{search}"
                <button onClick={() => setSearch("")} className="hover:text-red-500 ml-0.5"><X className="w-3.5 h-3.5" /></button>
              </span>
            )}
          </div>
        )}
      </div>
      
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200">
        <div className="p-4 flex justify-between items-center text-xs font-semibold">
          <div className="flex items-center gap-4 flex-wrap">
             <h3 className="font-bold text-slate-700">Danh sách Tài khoản ({displayedUsers.length})</h3>
             {selectedIds.length > 0 && (
               <div className="flex items-center gap-2 flex-wrap">
                 <button onClick={handleDeleteMultiple} disabled={deleting || moving || bulkStatusAction !== null}
                   className="flex items-center text-red-600 hover:text-red-700 hover:bg-red-50 font-bold text-xs py-1.5 px-2.5 rounded-lg border border-red-200 cursor-pointer transition-all">
                   <Trash2 className="w-3.5 h-3.5 mr-1" /> {deleting ? "Đang xóa..." : `Xóa (${selectedIds.length})`}
                 </button>

                 <button 
                   onClick={() => handleBulkStatus("LOCKED")} 
                   disabled={deleting || moving || bulkStatusAction !== null}
                   className="flex items-center bg-rose-600 hover:bg-rose-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs cursor-pointer transition-all shadow-sm disabled:opacity-60"
                 >
                   <Lock className="w-3.5 h-3.5 mr-1.5" /> {bulkStatusAction === "LOCKED" ? "Đang khóa..." : `Khóa (${selectedIds.length})`}
                 </button>

                 <button 
                   onClick={() => handleBulkStatus("ACTIVE")} 
                   disabled={deleting || moving || bulkStatusAction !== null}
                   className="flex items-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs cursor-pointer transition-all shadow-sm disabled:opacity-60"
                 >
                   <Unlock className="w-3.5 h-3.5 mr-1.5" /> {bulkStatusAction === "ACTIVE" ? "Đang mở khóa..." : `Mở khóa (${selectedIds.length})`}
                 </button>

                 <select
                   onChange={(e) => {
                     const val = e.target.value;
                     if (val) handleMoveGroup(val);
                     e.target.value = "";
                   }}
                   disabled={deleting || moving || bulkStatusAction !== null}
                   className="p-1.5 rounded-lg border text-xs bg-white border-slate-300 font-bold text-slate-700 cursor-pointer outline-none focus:border-[#48BFE3]"
                 >
                   <option value="">-- Chuyển sang Nhóm --</option>
                   {roles.map((r) => (
                     <option key={r.code} value={r.code}>{r.name}</option>
                   ))}
                 </select>
                 {filterRole !== "ALL" && (
                   <button
                     onClick={() => handleMoveGroup(filterRole)}
                     disabled={moving || bulkStatusAction !== null}
                     className="flex items-center bg-[#48BFE3] text-white hover:bg-[#009085] font-semibold py-1.5 px-3 rounded-lg text-xs cursor-pointer transition-all shadow-sm disabled:opacity-60"
                   >
                     <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Chuyển sang {roles.find((r) => r.code === filterRole)?.name}
                   </button>
                 )}
               </div>
             )}
          </div>

        </div>

        <div className="overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#003B3A] text-sm font-semibold text-xs text-white border-b border-[#003B3A]">
              <tr className="text-[11px] font-semibold whitespace-nowrap">
                <th className="p-2 w-12 text-center border border-white/15 font-semibold">
                  <input type="checkbox" className="w-4 h-4 rounded text-[#48BFE3]"
                    checked={displayedUsers.length > 0 && selectedIds.length === displayedUsers.length}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds(displayedUsers.map((u: any) => u.id));
                      else setSelectedIds([]);
                    }}
                  />
                </th>
                <th className="p-2 border border-white/15 font-semibold">Mã NV / Tên ĐN</th>
                <th className="p-2 border border-white/15 font-semibold">Họ và Tên</th>
                <th className="p-2 border border-white/15 font-semibold">Nhóm Quyền</th>
                <th className="p-2 border border-white/15 font-semibold text-teal-100">Môn học phân quyền (Sổ điểm & Thống kê)</th>
                <th className="p-2 border border-white/15 text-center w-36 font-semibold">Trạng thái</th>
                <th className="px-6 py-3 border-l border-white/15 font-semibold">Mật khẩu</th>
                <th className="p-2 text-right border border-white/15 font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">

              {paginatedUsers.map((u:any) => editingId === u.id ? (
                <tr key={u.id} className="bg-[#48BFE3]/10/30">
                  <td className="p-2 p-2 border border-slate-200"></td>
                  <td className="p-2 p-2 border border-slate-200"><input value={formData.employeeCode} onChange={e=>setFormData({...formData, employeeCode: e.target.value})} className="w-32 p-1.5 rounded border text-sm font-semibold border-slate-300" /></td>
                  <td className="p-2 p-2 border border-slate-200"><input value={formData.fullName} onChange={e=>setFormData({...formData, fullName: e.target.value})} className="w-full p-1.5 rounded border text-sm border-slate-300" /></td>
                  
                  <td className="p-2 p-2 border border-slate-200">
                    <select value={formData.roleCode} onChange={e=>setFormData({...formData, roleCode: e.target.value})} className="p-1.5 rounded border text-sm bg-white border-slate-300">
                      {roles.map((r:any) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
                    </select>
                    {formData.roleCode === "GDCS" && (
                      <div className="mt-2 p-2 bg-white border rounded-lg space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Gán Cơ sở quản lý:</p>
                        {campuses.map((c: any) => (
                          <label key={c.id} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 p-1 text-xs font-semibold">
                            <input type="checkbox" checked={formData.campusIds.includes(c.id)} onChange={() => !isCampusLocked && toggleCampus(c.id)} disabled={isCampusLocked} className="w-3 h-3" />
                            <span className="text-[11px] font-medium">{c.campusName}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </td>

                  <td className="p-2 border border-slate-200 min-w-[260px]">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#003B3A] flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-[#00A19A]" />
                          Gán môn học ({formData.subjectIds?.length || 0})
                        </span>
                        {formData.subjectIds?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, subjectIds: [] })}
                            className="text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Bỏ chọn hết
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={subjectSearch}
                        onChange={(e) => setSubjectSearch(e.target.value)}
                        placeholder="Tìm môn học..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-[#00A19A]"
                      />
                      <div className="max-h-40 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                        {subjects
                          .filter((s: any) => {
                            if (!subjectSearch.trim()) return true;
                            const q = cleanStr(subjectSearch);
                            return cleanStr(s.subjectName).includes(q) || cleanStr(s.subjectCode).includes(q);
                          })
                          .map((s: any) => (
                            <label key={s.id} className="flex items-center gap-2 cursor-pointer hover:bg-teal-50/60 px-1.5 py-1 rounded-md text-xs">
                              <input
                                type="checkbox"
                                checked={(formData.subjectIds || []).includes(s.id)}
                                onChange={() => toggleSubject(s.id)}
                                className="w-3.5 h-3.5 rounded text-[#00A19A]"
                              />
                              <span className="text-[11px] font-medium text-slate-700">
                                {s.subjectName} <span className="text-slate-400">({s.subjectCode})</span>
                              </span>
                            </label>
                          ))}
                      </div>
                    </div>
                  </td>
                  <td className="p-2 p-2 border border-slate-200"></td>

                  <td className="px-6 py-3 border-l border-slate-200"><input type="password" value={formData.password} onChange={e=>setFormData({...formData, password: e.target.value})} placeholder="(Bỏ trống nếu giữ nguyên)" className="w-48 p-1.5 rounded border text-sm border-slate-300" /></td>
                  <td className="p-2 p-2 text-right border border-slate-200">
                    <button onClick={handleSave} disabled={loading} className="px-2 py-1 text-green-600 hover:bg-green-100 rounded-lg mr-2"><CheckCircle2 className="w-5 h-5"/></button>
                    <button onClick={cancelEdit} className="px-2 py-1 text-slate-400 hover:bg-slate-200 rounded-lg"><X className="w-5 h-5"/></button>
                  </td>
                </tr>
              ) : (
                <tr key={u.id} className={"hover:bg-slate-50/50 transition-colors " + (selectedIds.includes(u.id) ? "bg-[#48BFE3]/10/30" : "")}>
                  <td className="p-2 p-2 text-center border border-slate-200">
                    <input type="checkbox" className="w-4 h-4 rounded text-[#48BFE3]"
                      checked={selectedIds.includes(u.id)}
                      onChange={e => {
                         if (e.target.checked) setSelectedIds([...selectedIds, u.id]);
                         else setSelectedIds(selectedIds.filter(id => id !== u.id));
                      }}
                    />
                  </td>
                  <td className="p-2 p-2 font-semibold text-slate-700 text-sm border border-slate-200">{u.email}</td>
                  <td className="p-2 p-2 text-slate-800 text-sm border border-slate-200">{u.fullName}</td>
                  
                  <td className="p-2 p-2 border border-slate-200">
                    <div className="flex flex-col gap-1">
                      <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#48BFE3]/10 text-teal-800 border border-[#48BFE3]/20 w-fit">
                        {roles.find((r:any) => r.code === u.role)?.name || u.role}
                      </span>
                      {u.campusIds && u.campusIds.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {Array.from(new Set(u.campusIds)).map((cid: any, cIdx: number) => {
                            const c = campuses.find((cx: any) => cx.id === cid);
                            return c ? <span key={`${cid}-${cIdx}`} className="text-[9px] text-emerald-600 font-bold uppercase text-xs font-semibold">{c.campusName}</span> : null;
                          })}
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="p-2 border border-slate-200">
                    {u.subjectIds && u.subjectIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {u.subjectIds.map((sid: string) => {
                          const sub = subjects.find((sx: any) => sx.id === sid);
                          return sub ? (
                            <span
                              key={sid}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]"
                            >
                              <BookOpen className="w-3 h-3 text-[#00A19A]" />
                              {sub.subjectName}
                            </span>
                          ) : null;
                        })}
                      </div>
                    ) : u.autoSubjectIds && u.autoSubjectIds.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {u.autoSubjectIds.map((sid: string) => {
                          const sub = subjects.find((sx: any) => sx.id === sid);
                          return sub ? (
                            <span
                              key={sid}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200"
                              title="Tự động nhận diện từ Phân công giảng dạy / Môn chính"
                            >
                              {sub.subjectName} (PCGD)
                            </span>
                          ) : null;
                        })}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">Theo nhóm quyền</span>
                    )}
                  </td>

                  <td className="p-2 p-2 border border-slate-200 text-center">
                    {u.status === "LOCKED" ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                        Đã khóa
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Hoạt động
                      </span>
                    )}
                  </td>

                  <td className="px-6 py-3 border-l border-slate-200 text-xs text-slate-400 italic">*** (Đã mã hóa)</td>
                  <td className="p-2 p-2 text-right border border-slate-200">
                    {u.status === "LOCKED" ? (
                      <button 
                        title="Mở khóa tài khoản này" 
                        onClick={() => handleToggleStatus(u.id, "ACTIVE", u.fullName)} 
                        disabled={togglingId === u.id || bulkStatusAction !== null}
                        className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors inline-flex items-center mr-1 cursor-pointer disabled:opacity-50"
                      >
                        <Unlock className="w-4 h-4"/>
                      </button>
                    ) : (
                      <button 
                        title="Khóa tài khoản này" 
                        onClick={() => handleToggleStatus(u.id, "LOCKED", u.fullName)} 
                        disabled={togglingId === u.id || bulkStatusAction !== null}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors inline-flex items-center mr-1 cursor-pointer disabled:opacity-50"
                      >
                        <Lock className="w-4 h-4"/>
                      </button>
                    )}
                    <button title="Chỉnh sửa thông tin" onClick={() => startEdit(u)} className="p-1.5 text-slate-400 hover:text-[#48BFE3] rounded-lg transition-colors inline-flex items-center mr-1 cursor-pointer"><Edit2 className="w-4 h-4"/></button>
                    <button title="Xóa tài khoản" onClick={() => handleDelete(u.id, u.fullName)} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition-colors inline-flex items-center cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* Pagination Control */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-slate-100 bg-slate-50 text-xs font-semibold rounded-b-2xl">
            <p className="text-slate-500 font-medium">
              Hiển thị {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, displayedUsers.length)} trên tổng số {displayedUsers.length} tài khoản
            </p>
            <div className="flex gap-1.5">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(currentPage - 1)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 transition-all cursor-pointer"
              >
                Trước
              </button>
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pNum = idx + 1;
                if (totalPages > 6 && Math.abs(pNum - currentPage) > 2 && pNum !== 1 && pNum !== totalPages) {
                  if (pNum === 2 || pNum === totalPages - 1) {
                    return <span key={`ellipsis-${pNum}`} className="px-1 text-slate-400 self-center">...</span>;
                  }
                  return null;
                }
                return (
                  <button
                    key={pNum}
                    onClick={() => setCurrentPage(pNum)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      currentPage === pNum
                        ? "bg-[#48BFE3] text-white border border-[#48BFE3]"
                        : "border border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
                    }`}
                  >
                    {pNum}
                  </button>
                );
              })}
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(currentPage + 1)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 transition-all cursor-pointer"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
