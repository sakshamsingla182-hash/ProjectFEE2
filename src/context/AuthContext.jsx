// import { createContext, useContext, useMemo, useCallback } from 'react'
// import { useLocalStorage } from '../hooks/useLocalStorage.js'

// const AuthContext = createContext(null)
// export function AuthProvider({ children }) {
//   const [users, setUsers] = useLocalStorage('vv-users', [])
//   const [currentUser, setCurrentUser] = useLocalStorage('vv-current-user', null)

//   const signup = useCallback(
//     ({ name, email, password }) => {
//       const existing = users.find((u) => u.email.toLowerCase() === email.toLowerCase())
//       if (existing) return { success: false, error: 'An account with this email already exists.' }
//       const newUser = { name, email, password }
//       setUsers((prev) => [...prev, newUser])
//       setCurrentUser({ name, email })
//       return { success: true }
//     },
//     [users, setUsers, setCurrentUser]
//   )

//   const login = useCallback(
//     ({ email, password }) => {
//       const match = users.find(
//         (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password
//       )
//       if (!match) return { success: false, error: 'Incorrect email or password.' }
//       setCurrentUser({ name: match.name, email: match.email })
//       return { success: true }
//     },
//     [users, setCurrentUser]
//   )

//   const logout = useCallback(() => setCurrentUser(null), [setCurrentUser])

//   const value = useMemo(
//     () => ({ currentUser, isAuthenticated: Boolean(currentUser), signup, login, logout }),
//     [currentUser, signup, login, logout]
//   )

//   return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
// }

// export function useAuth() {
//   const ctx = useContext(AuthContext)
//   if (!ctx) throw new Error('useAuth must be used within AuthProvider')
//   return ctx
// }

import { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user
      setCurrentUser(user ? {
        id: user.id,
        name: user.user_metadata?.full_name || 'User',
        email: user.email
      } : null)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user
        setCurrentUser(user ? {
          id: user.id,
          name: user.user_metadata?.full_name || 'User',
          email: user.email
        } : null)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  const signup = useCallback(async ({ name, email, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    })

    if (error) return { success: false, error: error.message }

    return {
      success: true,
      needsConfirmation: !data.session
    }
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) return { success: false, error: error.message }

    return { success: true }
  }, [])

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    return { success: !error, error: error?.message }
  }, [])

  const value = useMemo(
    () => ({
      currentUser,
      isAuthenticated: Boolean(currentUser),
      signup,
      login,
      logout
    }),
    [currentUser, signup, login, logout]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}