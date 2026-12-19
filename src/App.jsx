
import { useEffect, useState } from "react";
import {
  LayoutDashboard, FolderKanban, CheckSquare, Users, MessageCircle,
  Bell, LogOut, Plus, Search, Trash2, Edit, Calendar,
  Send, X, CheckCircle, Clock, Upload
} from "lucide-react";
import { supabase } from "./supabase";
import "./App.css";

const statuses = ["To Do", "In Progress", "Completed"];

export default function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [page, setPage] = useState("dashboard");

  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [editingProject, setEditingProject] = useState(null);

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskPriority, setTaskPriority] = useState("Medium");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");

  const [memberId, setMemberId] = useState("");
  const [memberRole, setMemberRole] = useState("Member");

  const [chatText, setChatText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user || null);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      loadProjects();
    } else {
      setProjects([]);
      setNotifications([]);
    }
  }, [user]);

  useEffect(() => {
    if (selected) {
      loadProjectData(selected);
    } else {
      setTasks([]);
      setMembers([]);
      setMessages([]);
    }
  }, [selected]);

  useEffect(() => {
    if (!selected) return;

    const projectId = selected.id;

    const channel = supabase
      .channel("w9-live-" + projectId)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "w9_tasks" },
        () => loadTasks(projectId)
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "w9_messages" },
        () => loadMessages(projectId)
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [selected]);

  async function signIn(e) {
    e.preventDefault();
    setAuthLoading(true);

    const action =
      authMode === "login"
        ? supabase.auth.signInWithPassword({ email, password })
        : supabase.auth.signUp({ email, password });

    const { error } = await action;

    setAuthLoading(false);

    setNotice(
      error
        ? error.message
        : authMode === "login"
          ? "Login successful!"
          : "Account created. Check your email if confirmation is enabled."
    );
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setSelected(null);
    setPage("dashboard");
    setSearch("");
  }

  async function loadProjects() {
    const { data, error } = await supabase
      .from("w9_projects")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error) setProjects(data || []);
    else setNotice(error.message);

    const { data: n, error: notificationError } = await supabase
      .from("w9_notifications")
      .select("*")
      .order("created_at", { ascending: false });

    if (!notificationError) setNotifications(n || []);
  }

  async function loadProjectData(project) {
    await Promise.all([
      loadTasks(project.id),
      loadMembers(project.id),
      loadMessages(project.id)
    ]);
  }

  async function loadTasks(id) {
    const { data, error } = await supabase
      .from("w9_tasks")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: false });

    if (!error) setTasks(data || []);
    else setNotice(error.message);
  }

  async function loadMembers(id) {
    const { data, error } = await supabase
      .from("w9_project_members")
      .select("*")
      .eq("project_id", id);

    if (!error) setMembers(data || []);
    else setNotice(error.message);
  }

  async function loadMessages(id) {
    const { data, error } = await supabase
      .from("w9_messages")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: true });

    if (!error) setMessages(data || []);
    else setNotice(error.message);
  }

  async function saveProject(e) {
    e.preventDefault();

    if (!projectName.trim()) return;

    let result;

    if (editingProject) {
      result = await supabase
        .from("w9_projects")
        .update({
          name: projectName.trim(),
          description: projectDescription.trim()
        })
        .eq("id", editingProject);
    } else {
      result = await supabase
        .from("w9_projects")
        .insert({
          name: projectName.trim(),
          description: projectDescription.trim(),
          created_by: user.id
        })
        .select()
        .single();

      if (!result.error && result.data) {
        await supabase.from("w9_project_members").insert({
          project_id: result.data.id,
          user_id: user.id,
          role: "Admin"
        });
      }
    }

    if (result.error) {
      setNotice(result.error.message);
    } else {
      setProjectName("");
      setProjectDescription("");
      setEditingProject(null);
      setNotice("Project saved successfully");
      loadProjects();
    }
  }

  function editProject(project) {
    setEditingProject(project.id);
    setProjectName(project.name);
    setProjectDescription(project.description || "");
    setPage("projects");
    setSelected(null);
  }

  async function deleteProject(id) {
    if (!confirm("Delete this project and its related data?")) return;

    const { error } = await supabase
      .from("w9_projects")
      .delete()
      .eq("id", id);

    if (error) {
      setNotice(error.message);
    } else {
      if (selected?.id === id) setSelected(null);
      setNotice("Project deleted");
      loadProjects();
    }
  }

  async function addTask(e) {
    e.preventDefault();

    if (!taskTitle.trim() || !selected) return;

    const title = taskTitle.trim();

    const { error } = await supabase.from("w9_tasks").insert({
      project_id: selected.id,
      title,
      description: taskDescription.trim(),
      priority: taskPriority,
      deadline: taskDeadline || null,
      assigned_to: taskAssignee || null,
      status: "To Do"
    });

    if (error) {
      setNotice(error.message);
    } else {
      setTaskTitle("");
      setTaskDescription("");
      setTaskDeadline("");
      setTaskAssignee("");
      setNotice("Task created");

      loadTasks(selected.id);
      await notify(selected.created_by, `New task created: ${title}`);
    }
  }

  async function updateTask(id, changes) {
    const { error } = await supabase
      .from("w9_tasks")
      .update(changes)
      .eq("id", id);

    if (error) setNotice(error.message);
    else loadTasks(selected.id);
  }

  async function deleteTask(id) {
    const { error } = await supabase
      .from("w9_tasks")
      .delete()
      .eq("id", id);

    if (error) setNotice(error.message);
    else loadTasks(selected.id);
  }

  async function addMember(e) {
    e.preventDefault();

    const newMemberId = memberId.trim();

    if (!newMemberId || !selected) return;

    const { error } = await supabase
      .from("w9_project_members")
      .insert({
        project_id: selected.id,
        user_id: newMemberId,
        role: memberRole
      });

    if (error) {
      setNotice(error.message);
    } else {
      setMemberId("");
      setNotice("Team member added");

      loadMembers(selected.id);

      await notify(
        newMemberId,
        `You were added to project: ${selected.name}`
      );
    }
  }

  async function changeRole(id, role) {
    const { error } = await supabase
      .from("w9_project_members")
      .update({ role })
      .eq("id", id);

    if (error) setNotice(error.message);
    else {
      setNotice("Member role updated");
      loadMembers(selected.id);
    }
  }

  async function removeMember(id) {
    const { error } = await supabase
      .from("w9_project_members")
      .delete()
      .eq("id", id);

    if (error) setNotice(error.message);
    else {
      setNotice("Team member removed");
      loadMembers(selected.id);
    }
  }

  async function notify(userId, content) {
    if (!userId) return;

    await supabase
      .from("w9_notifications")
      .insert({ user_id: userId, content });

    const { data } = await supabase
      .from("w9_notifications")
      .select("*")
      .order("created_at", { ascending: false });

    setNotifications(data || []);
  }

  async function sendMessage(e) {
    e.preventDefault();

    if (!chatText.trim() || !selected) return;

    const { error } = await supabase
      .from("w9_messages")
      .insert({
        project_id: selected.id,
        user_id: user.id,
        message: chatText.trim()
      });

    if (error) {
      setNotice(error.message);
    } else {
      setChatText("");
      loadMessages(selected.id);
    }
  }

  async function uploadFile(e) {
    const file = e.target.files?.[0];

    if (!file || !selected) return;

    setUploading(true);

    const safeName =
      `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

    const path = `${selected.id}/${safeName}`;

    const { error } = await supabase.storage
      .from("w9-project-files")
      .upload(path, file);

    setUploading(false);

    if (error) {
      setNotice(error.message);
    } else {
      setNotice("File uploaded successfully: " + safeName);
    }

    e.target.value = "";
  }

  async function markRead(id) {
    const { error } = await supabase
      .from("w9_notifications")
      .update({ is_read: true })
      .eq("id", id);

    if (error) {
      setNotice(error.message);
    } else {
      setNotifications(prev =>
        prev.map(n =>
          n.id === id ? { ...n, is_read: true } : n
        )
      );
    }
  }

  // SEARCH FILTERS - DECLARED ONLY ONCE

  const searchText = search.trim().toLowerCase();

  const visibleProjects = projects.filter(p =>
    !searchText ||
    `${p.name || ""} ${p.description || ""}`
      .toLowerCase()
      .includes(searchText)
  );

  const visibleTasks = tasks.filter(t =>
    (filter === "All" || t.status === filter) &&
    (
      !searchText ||
      `${t.title || ""} ${t.description || ""} ${t.priority || ""}`
        .toLowerCase()
        .includes(searchText)
    )
  );

  const visibleMembers = members.filter(m =>
    !searchText ||
    `${m.user_id || ""} ${m.role || ""}`
      .toLowerCase()
      .includes(searchText)
  );

  const visibleMessages = messages.filter(m =>
    !searchText ||
    String(m.message || "").toLowerCase().includes(searchText)
  );

  const visibleNotifications = notifications.filter(n =>
    !searchText ||
    String(n.content || "").toLowerCase().includes(searchText)
  );

  const myRole = selected?.created_by === user?.id
    ? "Admin"
    : members.find(m => m.user_id === user?.id)?.role || "Member";

  const showCurrentMember =
    !searchText ||
    (user?.email || "").toLowerCase().includes(searchText) ||
    myRole.toLowerCase().includes(searchText);

  const completed = tasks.filter(
    t => t.status === "Completed"
  ).length;

  const progress = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0;

  const unread = notifications.filter(n => !n.is_read).length;

  if (!user) {
    return (
      <div className="auth-page">
        <form className="auth-card" onSubmit={signIn}>
          <div className="brand-mark">W9</div>
          <h1>ProjectFlow</h1>
          <p>Plan projects. Collaborate better.</p>

          <label>Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Enter your email"
          />

          <label>Password</label>
          <input
            type="password"
            required
            minLength="6"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Enter password"
          />

          <button className="primary full" disabled={authLoading}>
            {authLoading
              ? "Please wait..."
              : authMode === "login"
                ? "Login"
                : "Create account"}
          </button>

          <p className="switch-auth">
            {authMode === "login"
              ? "New here?"
              : "Already registered?"}

            <button
              type="button"
              className="text-button"
              onClick={() =>
                setAuthMode(
                  authMode === "login" ? "signup" : "login"
                )
              }
            >
              {authMode === "login" ? "Sign up" : "Login"}
            </button>
          </p>

          {notice && <p className="notice">{notice}</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="logo">
          <span>W9</span> ProjectFlow
        </div>

        <div className="user-mini">
          <div className="avatar">
            {user.email?.[0]?.toUpperCase()}
          </div>
          <div>
            <b>{user.email?.split("@")[0]}</b>
            <small>Workspace member</small>
          </div>
        </div>

        <nav>
          <button
            className={page === "dashboard" ? "active" : ""}
            onClick={() => {
              setPage("dashboard");
              setSelected(null);
            }}
          >
            <LayoutDashboard size={18}/> Dashboard
          </button>

          <button
            className={page === "projects" ? "active" : ""}
            onClick={() => {
              setPage("projects");
              setSelected(null);
            }}
          >
            <FolderKanban size={18}/> Projects
          </button>

          <button
            className={page === "tasks" ? "active" : ""}
            onClick={() => setPage("tasks")}
          >
            <CheckSquare size={18}/> My Tasks
          </button>

          <button
            className={page === "team" ? "active" : ""}
            onClick={() => setPage("team")}
          >
            <Users size={18}/> Team
          </button>

          <button
            className={page === "chat" ? "active" : ""}
            onClick={() => setPage("chat")}
          >
            <MessageCircle size={18}/> Discussion
          </button>

          <button
            className={page === "notifications" ? "active" : ""}
            onClick={() => setPage("notifications")}
          >
            <Bell size={18}/> Notifications
            {unread > 0 && <em>{unread}</em>}
          </button>
        </nav>

        <button className="logout" onClick={logout}>
          <LogOut size={18}/> Logout
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h2>
              {selected
                ? selected.name
                : page === "dashboard"
                  ? "Dashboard"
                  : page === "projects"
                    ? "Projects"
                    : page === "tasks"
                      ? "My Tasks"
                      : page === "team"
                        ? "Team Members"
                        : page === "chat"
                          ? "Discussion"
                          : "Notifications"}
            </h2>

            <p>
              Welcome back, {user.email?.split("@")[0]}
            </p>
          </div>

          <div className="top-actions">
            <div className="search-box">
              <Search size={17}/>
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search..."
              />

              {search && (
                <button
                  type="button"
                  className="mini-icon"
                  onClick={() => setSearch("")}
                  title="Clear search"
                >
                  <X size={15}/>
                </button>
              )}
            </div>

            <button
              className="icon-btn"
              onClick={() => {
                setPage("notifications");
                setSelected(null);
              }}
            >
              <Bell size={19}/>
              {unread > 0 && <i/>}
            </button>
          </div>
        </header>

        {notice && (
          <div className="notice-bar">
            {notice}
            <button onClick={() => setNotice("")}>
              <X size={15}/>
            </button>
          </div>
        )}

        {/* DASHBOARD */}

        {page === "dashboard" && !selected && (
          <>
            <div className="welcome-banner">
              <div>
                <span>WORKSPACE OVERVIEW</span>
                <h1>Make great work happen.</h1>
                <p>
                  Manage projects, track tasks and collaborate with your team.
                </p>
              </div>

              <button
                className="light-button"
                onClick={() => {
                  setPage("projects");
                  setEditingProject(null);
                }}
              >
                <Plus size={17}/> New project
              </button>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-icon purple">
                  <FolderKanban/>
                </span>
                <small>Total projects</small>
                <strong>{projects.length}</strong>
                <p>Available in workspace</p>
              </div>

              <div className="stat-card">
                <span className="stat-icon blue">
                  <CheckSquare/>
                </span>
                <small>Total tasks</small>
                <strong>{tasks.length}</strong>
                <p>In selected project</p>
              </div>

              <div className="stat-card">
                <span className="stat-icon green">
                  <CheckCircle/>
                </span>
                <small>Completed tasks</small>
                <strong>{completed}</strong>
                <p>In selected project</p>
              </div>

              <div className="stat-card">
                <span className="stat-icon orange">
                  <Clock/>
                </span>
                <small>Unread alerts</small>
                <strong>{unread}</strong>
                <p>Notifications</p>
              </div>
            </div>

            <section className="section-card">
              <div className="section-heading">
                <div>
                  <h3>Your projects</h3>
                  <p>Choose a project to manage its work</p>
                </div>

                <button
                  className="outline-button"
                  onClick={() => setPage("projects")}
                >
                  View all
                </button>
              </div>

              <div className="project-grid">
                {visibleProjects.map(p => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    onOpen={() => {
                      setSelected(p);
                      setPage("tasks");
                    }}
                    onEdit={() => editProject(p)}
                    onDelete={() => deleteProject(p.id)}
                  />
                ))}

                {!visibleProjects.length && (
                  <Empty
                    text={
                      projects.length
                        ? "No matching projects found."
                        : "No projects yet. Create your first project."
                    }
                  />
                )}
              </div>
            </section>
          </>
        )}

        {/* PROJECTS */}

        {page === "projects" && !selected && (
          <section className="section-card">
            <div className="section-heading">
              <div>
                <h3>
                  {editingProject ? "Edit project" : "Create a project"}
                </h3>
                <p>Organise your work in one place</p>
              </div>
            </div>

            <form className="project-form" onSubmit={saveProject}>
              <input
                required
                value={projectName}
                onChange={e => setProjectName(e.target.value)}
                placeholder="Project name"
              />

              <input
                value={projectDescription}
                onChange={e => setProjectDescription(e.target.value)}
                placeholder="Project description"
              />

              <button className="primary">
                <Plus size={16}/>
                {editingProject ? "Save changes" : "Create project"}
              </button>

              {editingProject && (
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => {
                    setEditingProject(null);
                    setProjectName("");
                    setProjectDescription("");
                  }}
                >
                  Cancel
                </button>
              )}
            </form>

            <div className="section-heading project-list-title">
              <div>
                <h3>All projects</h3>
                <p>{visibleProjects.length} matching project(s)</p>
              </div>
            </div>

            <div className="project-grid">
              {visibleProjects.map(p => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={() => {
                    setSelected(p);
                    setPage("tasks");
                  }}
                  onEdit={() => editProject(p)}
                  onDelete={() => deleteProject(p.id)}
                />
              ))}

              {!visibleProjects.length && (
                <Empty text="No matching projects found."/>
              )}
            </div>
          </section>
        )}

        {/* SELECTED PROJECT TOOLBAR */}

        {selected && (
          <div className="project-toolbar">
            <button
              className="outline-button"
              onClick={() => {
                setSelected(null);
                setPage("projects");
              }}
            >
              ← All projects
            </button>

            <span className="role-chip">{myRole}</span>

            <span className="progress-label">
              Progress: {progress}%
            </span>

            <div className="progress-track">
              <div style={{ width: `${progress}%` }}/>
            </div>
          </div>
        )}

        {/* TASK BOARD */}

        {page === "tasks" && selected && (
          <section className="section-card">
            <div className="section-heading">
              <div>
                <h3>Task board</h3>
                <p>Create and track project tasks</p>
              </div>
            </div>

            <form className="task-form" onSubmit={addTask}>
              <input
                required
                value={taskTitle}
                onChange={e => setTaskTitle(e.target.value)}
                placeholder="Task title"
              />

              <input
                value={taskDescription}
                onChange={e => setTaskDescription(e.target.value)}
                placeholder="Description"
              />

              <select
                value={taskPriority}
                onChange={e => setTaskPriority(e.target.value)}
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>

              <input
                type="date"
                value={taskDeadline}
                onChange={e => setTaskDeadline(e.target.value)}
              />

              <select
                value={taskAssignee}
                onChange={e => setTaskAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {members.map(m => (
                  <option key={m.id} value={m.user_id}>
                    {m.user_id === user.id
                      ? "Me"
                      : m.user_id.slice(0, 8)}
                  </option>
                ))}
              </select>

              <button className="primary">
                <Plus size={16}/> Add task
              </button>
            </form>

            <div className="board-filter">
              <span>Filter tasks</span>
              <select
                value={filter}
                onChange={e => setFilter(e.target.value)}
              >
                <option>All</option>
                {statuses.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="kanban">
              {statuses.map(status => (
                <div className="kanban-column" key={status}>
                  <div className="column-title">
                    <h4>{status}</h4>
                    <span>
                      {visibleTasks.filter(t => t.status === status).length}
                    </span>
                  </div>

                  {visibleTasks
                    .filter(t => t.status === status)
                    .map(task => (
                      <div className="task-card" key={task.id}>
                        <div className="task-card-top">
                          <span
                            className={`priority ${(task.priority || "medium").toLowerCase()}`}
                          >
                            {task.priority}
                          </span>

                          <button
                            className="mini-icon"
                            onClick={() => deleteTask(task.id)}
                          >
                            <Trash2 size={15}/>
                          </button>
                        </div>

                        <h4>{task.title}</h4>
                        <p>{task.description}</p>

                        <div className="task-meta">
                          {task.deadline && (
                            <span>
                              <Calendar size={13}/>
                              {task.deadline}
                            </span>
                          )}

                          {task.assigned_to && (
                            <span>
                              <Users size={13}/>
                              {task.assigned_to === user.id
                                ? "Me"
                                : task.assigned_to.slice(0, 8)}
                            </span>
                          )}
                        </div>

                        <select
                          value={task.status}
                          onChange={e =>
                            updateTask(task.id, {
                              status: e.target.value
                            })
                          }
                        >
                          {statuses.map(s => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    ))}

                  {!visibleTasks.some(t => t.status === status) && (
                    <p className="empty-column">No tasks here</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TEAM */}

        {page === "team" && selected && (
          <section className="section-card">
            <div className="section-heading">
              <div>
                <h3>Team members</h3>
                <p>Manage project access and roles</p>
              </div>
            </div>

            <form className="member-form" onSubmit={addMember}>
              <input
                required
                value={memberId}
                onChange={e => setMemberId(e.target.value)}
                placeholder="Member's Supabase User UID"
              />

              <select
                value={memberRole}
                onChange={e => setMemberRole(e.target.value)}
              >
                <option>Member</option>
                <option>Manager</option>
                <option>Admin</option>
              </select>

              <button className="primary">
                <Plus size={16}/> Add member
              </button>
            </form>

            <p className="helper-text">
              Use the user's ID from Supabase Authentication → Users.
              They must have registered first.
            </p>

            <div className="member-list">
              {showCurrentMember && (
                <div className="member-row">
                  <div className="avatar">
                    {user.email?.[0]?.toUpperCase()}
                  </div>

                  <div className="member-info">
                    <b>You</b>
                    <small>{user.email}</small>
                  </div>

                  <span className="role-chip">{myRole}</span>
                </div>
              )}

              {visibleMembers
                .filter(m => m.user_id !== user.id)
                .map(m => (
                  <div className="member-row" key={m.id}>
                    <div className="avatar">
                      {m.user_id.slice(0, 1).toUpperCase()}
                    </div>

                    <div className="member-info">
                      <b>{m.user_id.slice(0, 13)}...</b>
                      <small>User ID</small>
                    </div>

                    <select
                      value={m.role}
                      onChange={e =>
                        changeRole(m.id, e.target.value)
                      }
                    >
                      <option>Member</option>
                      <option>Manager</option>
                      <option>Admin</option>
                    </select>

                    <button
                      className="mini-icon"
                      onClick={() => removeMember(m.id)}
                    >
                      <Trash2 size={16}/>
                    </button>
                  </div>
                ))}

              {!showCurrentMember &&
                !visibleMembers.some(m => m.user_id !== user.id) && (
                  <Empty text="No matching team members found."/>
                )}
            </div>
          </section>
        )}

        {/* DISCUSSION */}

        {page === "chat" && selected && (
          <section className="section-card chat-card">
            <div className="section-heading">
              <div>
                <h3>Project discussion</h3>
                <p>Messages update in real time</p>
              </div>
            </div>

            <div className="chat-messages">
              {visibleMessages.map(m => (
                <div
                  className={`chat-message ${m.user_id === user.id ? "mine" : ""}`}
                  key={m.id}
                >
                  <small>
                    {m.user_id === user.id
                      ? "You"
                      : m.user_id.slice(0, 10)}
                  </small>

                  <p>{m.message}</p>

                  <time>
                    {new Date(m.created_at).toLocaleString()}
                  </time>
                </div>
              ))}

              {!visibleMessages.length && (
                <Empty
                  text={
                    messages.length
                      ? "No matching messages found."
                      : "No messages yet. Start the discussion."
                  }
                />
              )}
            </div>

            <form className="chat-form" onSubmit={sendMessage}>
              <input
                value={chatText}
                onChange={e => setChatText(e.target.value)}
                placeholder="Write a message..."
                required
              />

              <button className="primary">
                <Send size={17}/> Send
              </button>
            </form>
          </section>
        )}

        {/* NOTIFICATIONS */}

        {page === "notifications" && (
          <section className="section-card">
            <div className="section-heading">
              <div>
                <h3>Notifications</h3>
                <p>Project alerts and updates</p>
              </div>
            </div>

            <div className="notification-list">
              {visibleNotifications.map(n => (
                <div
                  className={`notification-row ${n.is_read ? "" : "unread"}`}
                  key={n.id}
                >
                  <span className="notification-icon">
                    <Bell size={18}/>
                  </span>

                  <div>
                    <b>{n.content}</b>
                    <small>
                      {new Date(n.created_at).toLocaleString()}
                    </small>
                  </div>

                  {!n.is_read && (
                    <button
                      className="outline-button"
                      onClick={() => markRead(n.id)}
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}

              {!visibleNotifications.length && (
                <Empty
                  text={
                    notifications.length
                      ? "No matching notifications found."
                      : "You're all caught up. No notifications yet."
                  }
                />
              )}
            </div>
          </section>
        )}

        {/* TASKS WITHOUT SELECTED PROJECT */}

        {page === "tasks" && !selected && (
          <section className="section-card">
            <h3>Choose a project</h3>
            <p>Select a project to view its task board.</p>

            <div className="project-grid">
              {visibleProjects.map(p => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={() => {
                    setSelected(p);
                    setPage("tasks");
                  }}
                  onEdit={() => editProject(p)}
                  onDelete={() => deleteProject(p.id)}
                />
              ))}

              {!visibleProjects.length && (
                <Empty text="No matching projects found."/>
              )}
            </div>
          </section>
        )}

        {page === "team" && !selected && (
          <Empty text="Open a project to manage its team members."/>
        )}

        {page === "chat" && !selected && (
          <Empty text="Open a project to view its discussion."/>
        )}

        {/* PROJECT FILES */}

        {selected &&
          (page === "tasks" || page === "team" || page === "chat") && (
            <section className="section-card file-section">
              <div className="section-heading">
                <div>
                  <h3>Project files</h3>
                  <p>Upload documents and attachments</p>
                </div>
              </div>

              <label className="upload-button">
                <Upload size={17}/>
                {uploading ? "Uploading..." : "Upload file"}

                <input
                  type="file"
                  hidden
                  disabled={uploading}
                  onChange={uploadFile}
                />
              </label>

              <p className="helper-text">
                Files are saved in the private w9-project-files bucket.
              </p>
            </section>
          )}
      </main>
    </div>
  );
}

function ProjectCard({ project, onOpen, onEdit, onDelete }) {
  return (
    <div className="project-card">
      <div className="project-card-icon">
        <FolderKanban size={21}/>
      </div>

      <h4>{project.name}</h4>

      <p>
        {project.description || "No description added."}
      </p>

      <small>
        Created {new Date(project.created_at).toLocaleDateString()}
      </small>

      <div className="project-card-actions">
        <button className="primary" onClick={onOpen}>
          Open project
        </button>

        <button
          className="mini-icon"
          title="Edit"
          onClick={onEdit}
        >
          <Edit size={16}/>
        </button>

        <button
          className="mini-icon danger"
          title="Delete"
          onClick={onDelete}
        >
          <Trash2 size={16}/>
        </button>
      </div>
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="empty-state">
      <FolderKanban size={30}/>
      <p>{text}</p>
    </div>
  );
}
