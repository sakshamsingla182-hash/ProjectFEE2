// import { createContext, useContext, useMemo, useCallback, useState } from 'react'
// import { useLocalStorage } from '../hooks/useLocalStorage.js'

// const BucketContext = createContext(null)

// export function BucketProvider({ children }) {
//   const [items, setItems] = useLocalStorage('vv-trip-bucket', [])
//   const [isOpen, setIsOpen] = useState(false)

//   const addItem = useCallback(
//     (item) => {
//       setItems((prev) => {
//         if (prev.some((p) => p.id === item.id)) return prev
//         return [...prev, { travelers: 1, days: 1, ...item, addedAt: Date.now() }]
//       })
//       setIsOpen(true)
//     },
//     [setItems]
//   )

//   const removeItem = useCallback(
//     (id) => {
//       setItems((prev) => prev.filter((p) => p.id !== id))
//     },
//     [setItems]
//   )

//   const clearBucket = useCallback(() => setItems([]), [setItems])

//   const isInBucket = useCallback((id) => items.some((p) => p.id === id), [items])

//   const openBucket = useCallback(() => setIsOpen(true), [])
//   const closeBucket = useCallback(() => setIsOpen(false), [])
//   const toggleBucket = useCallback(() => setIsOpen((o) => !o), [])

//   const totalCost = useMemo(
//     () => items.reduce((sum, item) => sum + (item.cost || 0), 0),
//     [items]
//   )

//   const value = useMemo(
//     () => ({
//       items,
//       count: items.length,
//       totalCost,
//       addItem,
//       removeItem,
//       clearBucket,
//       isInBucket,
//       isOpen,
//       openBucket,
//       closeBucket,
//       toggleBucket,
//     }),
//     [items, totalCost, addItem, removeItem, clearBucket, isInBucket, isOpen, openBucket, closeBucket, toggleBucket]
//   )

//   return <BucketContext.Provider value={value}>{children}</BucketContext.Provider>
// }

// export function useBucket() {
//   const ctx = useContext(BucketContext)
//   if (!ctx) throw new Error('useBucket must be used within BucketProvider')
//   return ctx
// }


import { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient.js'

const BucketContext = createContext(null)

export function BucketProvider({ children }) {
  const [items, setItems] = useState([])
  const [userId, setUserId] = useState(null)
  const [bucketId, setBucketId] = useState(null)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user?.id || null)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUserId(session?.user?.id || null)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  const getBucketId = async (id) => {
    const { data, error } = await supabase
      .from('trip_buckets')
      .select('bucket_id')
      .eq('user_id', id)
      .limit(1)
      .maybeSingle()

    if (error) throw error
    if (data) return data.bucket_id

    const { data: newBucket, error: insertError } = await supabase
      .from('trip_buckets')
      .insert({ user_id: id })
      .select('bucket_id')
      .single()

    if (insertError) throw insertError
    return newBucket.bucket_id
  }

  useEffect(() => {
    let active = true

    const loadBucket = async () => {
      setItems([])
      setBucketId(null)

      if (!userId) return

      try {
        const id = await getBucketId(userId)

        const { data, error } = await supabase
          .from('trip_bucket_items')
          .select('*')
          .eq('bucket_id', id)
          .order('created_at', { ascending: true })

        if (error) throw error

        if (active) {
          setBucketId(id)
          setItems((data || []).map((row) => ({
            ...row.item_data,
            id: row.item_key
          })))
        }
      } catch (error) {
        console.error('Bucket loading error:', error)
        alert('Bucket loading error: ' + error.message)
      }
    }

    loadBucket()

    return () => {
      active = false
    }
  }, [userId])

  const addItem = useCallback(async (item) => {
    if (!userId) {
      alert('Please login first.')
      return
    }

    try {
      const id = bucketId || await getBucketId(userId)
      setBucketId(id)

      if (items.some((p) => p.id === item.id)) {
        setIsOpen(true)
        return
      }

      const newItem = {
        travelers: 1,
        days: 1,
        ...item,
        addedAt: Date.now()
      }

      // Save flight details in flights table
      if (item.type === 'flight' && item.flightDetails) {
        const { error: flightError } = await supabase
          .from('flights')
          .insert(item.flightDetails)

        if (flightError) throw flightError
      }

      // Save every item in trip bucket
      const { error } = await supabase
        .from('trip_bucket_items')
        .insert({
          bucket_id: id,
          item_key: String(item.id),
          item_type: item.type || 'destination',
          item_title: item.title || item.name || 'Destination',
          item_subtitle: item.subtitle || null,
          state_id: item.stateId ? Number(item.stateId) : null,
          city_id: item.cityId ? Number(item.cityId) : null,
          attraction_name: item.title || item.name || null,
          item_data: newItem
        })

      if (error) throw error

      setItems((prev) => [...prev, newItem])
      setIsOpen(true)
    } catch (error) {
      console.error('Bucket update error:', error)
      alert('Bucket error: ' + error.message)
    }
  }, [items, userId, bucketId])

  const removeItem = useCallback(async (id) => {
    if (!userId || !bucketId) return

    try {
      const { error } = await supabase
        .from('trip_bucket_items')
        .delete()
        .eq('bucket_id', bucketId)
        .eq('item_key', String(id))

      if (error) throw error

      setItems((prev) => prev.filter((p) => p.id !== id))
    } catch (error) {
      console.error('Bucket remove error:', error)
      alert('Bucket error: ' + error.message)
    }
  }, [userId, bucketId])

  const clearBucket = useCallback(async () => {
    if (!userId || !bucketId) return

    try {
      const { error } = await supabase
        .from('trip_bucket_items')
        .delete()
        .eq('bucket_id', bucketId)

      if (error) throw error

      setItems([])
    } catch (error) {
      console.error('Bucket clear error:', error)
      alert('Bucket error: ' + error.message)
    }
  }, [userId, bucketId])

  const isInBucket = useCallback(
    (id) => items.some((p) => p.id === id),
    [items]
  )

  const openBucket = useCallback(() => setIsOpen(true), [])
  const closeBucket = useCallback(() => setIsOpen(false), [])
  const toggleBucket = useCallback(() => setIsOpen((o) => !o), [])

  const totalCost = useMemo(
    () => items.reduce((sum, item) => sum + (item.cost || 0), 0),
    [items]
  )

  const value = useMemo(() => ({
    items,
    count: items.length,
    totalCost,
    addItem,
    removeItem,
    clearBucket,
    isInBucket,
    isOpen,
    openBucket,
    closeBucket,
    toggleBucket
  }), [
    items, totalCost, addItem, removeItem, clearBucket,
    isInBucket, isOpen, openBucket, closeBucket, toggleBucket
  ])

  return (
    <BucketContext.Provider value={value}>
      {children}
    </BucketContext.Provider>
  )
}

export function useBucket() {
  const ctx = useContext(BucketContext)
  if (!ctx) throw new Error('useBucket must be used within BucketProvider')
  return ctx
}
