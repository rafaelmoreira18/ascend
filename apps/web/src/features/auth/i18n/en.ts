export const en = {
  landing: {
    promise: 'Run your life on purpose.',
    sub: 'Habits, goals and a morning ritual in one calm instrument. See where you stand, decide what matters, act on it every day.',
    tryDemo: 'Try the demo',
    signIn: 'Sign in with e-mail',
    demoNote: 'No sign-up. A private account with 90 days of sample data, erased after 24 hours.',
    proofs: {
      kinds: {
        title: 'Five kinds of habit.',
        body: 'Build, quit, count, time or weekly, each with the control that fits.',
      },
      offline: {
        title: 'Works offline.',
        body: 'Check in anywhere. It syncs when the connection is back.',
      },
      private: {
        title: 'Yours alone.',
        body: 'Every account is isolated in the database, the demo included.',
      },
    },
  },
  signIn: {
    title: 'Sign in with e-mail',
    body: 'We send you a link that signs you in. There is no password to remember.',
    email: 'E-mail',
    placeholder: 'you@example.com',
    send: 'Send the link',
    invalid: 'Enter a valid e-mail address.',
    sentTitle: 'Check your inbox',
    sentBody: 'If {{email}} can sign in, a link is on its way. It works once and expires in 15 minutes.',
    useAnother: 'Use another e-mail',
  },
  link: {
    verifying: 'Signing you in…',
    invalidTitle: 'This link has expired',
    invalidBody: 'Sign-in links work once and last 15 minutes. Ask for a new one and open it on this device.',
    missingTitle: 'This link is incomplete',
    missingBody: 'Open the link from the e-mail again, or ask for a new one.',
    requestNew: 'Send me a new link',
  },
};

export type AuthDictionary = typeof en;
