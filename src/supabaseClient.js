import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://llxzsqpdtrjemfpuxpyj.supabase.co'
const supabaseAnonKey = 'sb_publishable_TTVkqFTNsflW67nWLZcN4A_3WA53O8-'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)