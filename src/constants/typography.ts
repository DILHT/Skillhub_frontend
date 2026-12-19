import type { TextStyle } from 'react-native';

export const TYPOGRAPHY = {
    // Inter — the NEARBY product font (brand guidelines §3). The files are
    // loaded app-wide in App.tsx; every key maps to a pre-loaded face so
    // `fontFamily` never requests a font that isn't loaded.
    fontFamily:{
        regular:'Inter_400Regular',
        medium:'Inter_500Medium',
        bold:'Inter_600SemiBold'
    },

    // Real weight scale. These are the values that render.
    // Typed as TextStyle['fontWeight'] so `as const` string literals are
    // assignable to a style object without a cast at every call site.
    fontWeight: {
        regular:  '400',
        medium:   '500',
        semibold: '600',
        bold:     '700',
    } satisfies Record<string, TextStyle['fontWeight']>,

    fontSize:{
        xs:11,
        sm:13,
        md:15,
        lg:17,
        xl:20,
        xxl:24,
        xxxl:30,
    },

    lineHeight:{
        tight:1.2,
        normal:1.5,
        relaxed:1.7,
    },

} as const;