import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

const navItems = [
  { to: '/tickets', label: 'Tickets' },
  { to: '/mcp-tokens', label: 'MCP tokens' },
]

export function AppLayout() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    setLogoutError('')

    try {
      await logout()
    } catch {
      setLogoutError('Could not sign out. Check your connection and try again.')
      return
    }

    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">OD</span>
          <span>OpsDesk</span>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? 'nav-link nav-link-active' : 'nav-link'
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {user ? (
          <p className="helper-text sidebar-user">
            {user.username} · {user.role.toLowerCase()}
          </p>
        ) : null}

        <button className="logout-button" type="button" onClick={handleLogout}>
          Logout
        </button>
        {logoutError ? <p className="form-error">{logoutError}</p> : null}
      </aside>

      <main className="main-content">
        {/* A new key remounts the page if another tab signs in as someone else, so that nothing on
            screen, such as a newly created token, outlives its owner. */}
        <Outlet key={user?.id} />
      </main>
    </div>
  )
}
