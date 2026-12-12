// import { createContext, useContext, useMemo, useCallback } from 'react'
// import { useLocalStorage } from '../hooks/useLocalStorage.js'

// const WishlistContext = createContext(null)

// export function WishlistProvider({ children }) {
//   const [items, setItems] = useLocalStorage('vv-wishlist', [])

//   const toggleWishlist = useCallback(
//     (item) => {
//       setItems((prev) => {
//         const exists = prev.some((p) => p.id === item.id)
//         if (exists) return prev.filter((p) => p.id !== item.id)
//         return [...prev, { ...item, addedAt: Date.now() }]
//       })
//     },
//     [setItems]
//   )

//   const removeItem = useCallback(
//     (id) => setItems((prev) => prev.filter((p) => p.id !== id)),
//     [setItems]
//   )

//   const isWishlisted = useCallback((id) => items.some((p) => p.id === id), [items])

//   const value = useMemo(
//     () => ({ items, count: items.length, toggleWishlist, removeItem, isWishlisted }),
//     [items, toggleWishlist, removeItem, isWishlisted]
//   )

//   return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
// }

// export function useWishlist() {
//   const ctx = useContext(WishlistContext)
//   if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
//   return ctx
// }


import { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient.js'

const WishlistContext = createContext(null)

export function WishlistProvider({ children }) {
  const [items, setItems] = useState([])
  const [userId, setUserId] = useState(null)
  const [wishlistId, setWishlistId] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error(error)
        return
      }
      setUserId(data.session?.user?.id || null)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUserId(session?.user?.id || null)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  const getWishlistId = async (id) => {
    const { data, error } = await supabase
      .from('wishlists')
      .select('wishlist_id')
      .eq('user_id', id)
      .limit(1)
      .maybeSingle()

    if (error) throw error
    if (data) return data.wishlist_id

    const { data: newWishlist, error: insertError } = await supabase
      .from('wishlists')
      .insert({ user_id: id })
      .select('wishlist_id')
      .single()

    if (insertError) throw insertError
    return newWishlist.wishlist_id
  }

  useEffect(() => {
    let active = true

    const loadWishlist = async () => {
      setItems([])
      setWishlistId(null)

      if (!userId) return

      try {
        const id = await getWishlistId(userId)

        const { data, error } = await supabase
          .from('wishlist_items')
          .select('*')
          .eq('wishlist_id', id)
          .order('created_at', { ascending: true })

        if (error) throw error

        if (active) {
          setWishlistId(id)
          setItems((data || []).map((row) => ({
            ...row.item_data,
            id: row.item_key,
            type: row.item_type,
            title: row.item_title,
            subtitle: row.item_subtitle
          })))
        }
      } catch (error) {
        console.error('Wishlist loading error:', error)
        alert('Wishlist loading error: ' + error.message)
      }
    }

    loadWishlist()

    return () => {
      active = false
    }
  }, [userId])

  const toggleWishlist = useCallback(async (item) => {
    if (!userId) {
      alert('Please login first.')
      return
    }

    try {
      const id = wishlistId || await getWishlistId(userId)
      setWishlistId(id)

      const exists = items.some((p) => p.id === item.id)

      if (exists) {
        const { error } = await supabase
          .from('wishlist_items')
          .delete()
          .eq('wishlist_id', id)
          .eq('item_key', String(item.id))

        if (error) throw error

        setItems((prev) => prev.filter((p) => p.id !== item.id))
      } else {
        const parts = String(item.id).split('-')

        const { data, error } = await supabase
          .from('wishlist_items')
          .insert({
            wishlist_id: id,
            item_key: String(item.id),
            item_type: item.type,
            item_title: item.title,
            item_subtitle: item.subtitle || null,
            state_id: item.type === 'state' || item.type === 'city'
              ? Number(parts[1]) || null : null,
            city_id: item.type === 'city'
              ? Number(parts[2]) || null : null,
            attraction_name: item.title,
            item_data: { ...item, addedAt: Date.now() }
          })
          .select()
          .single()

        if (error) throw error

        setItems((prev) => [...prev, {
          ...data.item_data,
          id: data.item_key,
          type: data.item_type,
          title: data.item_title,
          subtitle: data.item_subtitle
        }])
      }
    } catch (error) {
      console.error('Wishlist update error:', error)
      alert('Wishlist error: ' + error.message)
    }
  }, [items, userId, wishlistId])

  const removeItem = useCallback(async (id) => {
    if (!userId || !wishlistId) {
      alert('Please login first.')
      return
    }

    try {
      const { error } = await supabase
        .from('wishlist_items')
        .delete()
        .eq('wishlist_id', wishlistId)
        .eq('item_key', String(id))

      if (error) throw error

      setItems((prev) => prev.filter((p) => p.id !== id))
    } catch (error) {
      console.error('Wishlist remove error:', error)
      alert('Wishlist error: ' + error.message)
    }
  }, [userId, wishlistId])

  const isWishlisted = useCallback(
    (id) => items.some((p) => p.id === id),
    [items]
  )

  const value = useMemo(() => ({
    items,
    count: items.length,
    toggleWishlist,
    removeItem,
    isWishlisted
  }), [items, toggleWishlist, removeItem, isWishlisted])

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}
