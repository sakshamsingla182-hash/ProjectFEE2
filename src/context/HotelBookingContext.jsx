// import { createContext, useContext, useMemo, useCallback } from 'react'
// import { useLocalStorage } from '../hooks/useLocalStorage.js'

// const HotelBookingContext = createContext(null)
// export function HotelBookingProvider({ children }) {
//   const [bookings, setBookings] = useLocalStorage('vv-hotel-bookings', [])
//   const addBooking = useCallback(
//     (booking) => {
//       const reference = `VVH-${Date.now().toString(36).toUpperCase().slice(-6)}`
//       const record = { ...booking, id: reference, status: 'Confirmed', bookedAt: Date.now() }
//       setBookings((prev) => [record, ...prev])
//       return record
//     },
//     [setBookings]
//   )

//   const cancelBooking = useCallback(
//     (id) => {
//       setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: 'Cancelled' } : b)))
//     },
//     [setBookings]
//   )

//   const removeBooking = useCallback(
//     (id) => {
//       setBookings((prev) => prev.filter((b) => b.id !== id))
//     },
//     [setBookings]
//   )

//   const activeCount = useMemo(() => bookings.filter((b) => b.status === 'Confirmed').length, [bookings])

//   const value = useMemo(
//     () => ({ bookings, activeCount, addBooking, cancelBooking, removeBooking }),
//     [bookings, activeCount, addBooking, cancelBooking, removeBooking]
//   )

//   return <HotelBookingContext.Provider value={value}>{children}</HotelBookingContext.Provider>
// }

// export function useHotelBookings() {
//   const ctx = useContext(HotelBookingContext)
//   if (!ctx) throw new Error('useHotelBookings must be used within HotelBookingProvider')
//   return ctx
// }



import { createContext, useContext, useMemo, useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient.js'

const HotelBookingContext = createContext(null)

export function HotelBookingProvider({ children }) {
  const [bookings, setBookings] = useState([])
  const [userId, setUserId] = useState(null)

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

  useEffect(() => {
    let active = true

    const loadBookings = async () => {
      setBookings([])
      if (!userId) return

      const { data, error } = await supabase
        .from('hotel_bookings')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (error) {
        alert('Bookings loading error: ' + error.message)
        return
      }

      if (active) {
        setBookings((data || []).map((row) => ({
          ...row.booking_details,
          id: row.booking_reference,
          total: Number(row.total_amount),
          status: row.booking_status
        })))
      }
    }

    loadBookings()
    return () => { active = false }
  }, [userId])

  const addBooking = useCallback(async (booking) => {
    if (!userId) throw new Error('Please login first.')

    let { data: hotel, error } = await supabase
      .from('hotels')
      .select('hotel_id')
      .eq('hotel_name', booking.hotelName)
      .maybeSingle()

    if (error) throw error

    if (!hotel) {
      const result = await supabase
        .from('hotels')
        .insert({
          hotel_name: booking.hotelName,
          city_id: null,
          price_per_night: booking.total / (1.12 * booking.nights * booking.rooms),
          rating: Number(booking.stars)
        })
        .select('hotel_id')
        .single()

      if (result.error) throw result.error
      hotel = result.data
    }

    const reference = `VVH-${Date.now().toString(36).toUpperCase().slice(-6)}`
    const record = {
      ...booking,
      id: reference,
      status: 'Confirmed',
      bookedAt: Date.now()
    }

    const { error: bookingError } = await supabase
      .from('hotel_bookings')
      .insert({
        user_id: userId,
        hotel_id: hotel.hotel_id,
        check_in: booking.checkIn,
        check_out: booking.checkOut,
        total_amount: booking.total,
        booking_status: 'Confirmed',
        booking_reference: reference,
        booking_details: record
      })

    if (bookingError) throw bookingError

    setBookings((prev) => [record, ...prev])
    return record
  }, [userId])

  const cancelBooking = useCallback(async (id) => {
    const { error } = await supabase
      .from('hotel_bookings')
      .update({ booking_status: 'Cancelled' })
      .eq('booking_reference', id)
      .eq('user_id', userId)

    if (error) {
      alert('Cancellation error: ' + error.message)
      return
    }

    setBookings((prev) =>
      prev.map((b) => b.id === id ? { ...b, status: 'Cancelled' } : b)
    )
  }, [userId])

  const removeBooking = useCallback(async (id) => {
    const { error } = await supabase
      .from('hotel_bookings')
      .delete()
      .eq('booking_reference', id)
      .eq('user_id', userId)

    if (error) {
      alert('Remove error: ' + error.message)
      return
    }

    setBookings((prev) => prev.filter((b) => b.id !== id))
  }, [userId])

  const activeCount = useMemo(
    () => bookings.filter((b) => b.status === 'Confirmed').length,
    [bookings]
  )

  const value = useMemo(() => ({
    bookings,
    activeCount,
    addBooking,
    cancelBooking,
    removeBooking
  }), [bookings, activeCount, addBooking, cancelBooking, removeBooking])

  return (
    <HotelBookingContext.Provider value={value}>
      {children}
    </HotelBookingContext.Provider>
  )
}

export function useHotelBookings() {
  const ctx = useContext(HotelBookingContext)
  if (!ctx) throw new Error('useHotelBookings must be used within HotelBookingProvider')
  return ctx
}
