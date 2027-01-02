/**
 * The privacy policy, as structured text. One source for the in-app screen
 * (Profile → About → Privacy policy, also opened from Health Connect) and the
 * gateway's public `/privacy` page that the Play listing links to.
 * Keep it true to what the code does; update `updated` when it changes.
 */
export interface PolicySection {
  title: string;
  paragraphs: string[];
}

export const PRIVACY_POLICY: { title: string; updated: string; intro: string[]; sections: PolicySection[] } = {
  title: 'Thrumwell Privacy Policy',
  updated: '2027-01-02',
  intro: [
    'Thrumwell is a personal nutrition and fitness tracker that works offline. There is no account and no registration, and there are no ads or analytics trackers.',
  ],
  sections: [
    {
      title: 'Data stored on your device',
      paragraphs: [
        "Your profile, goals, meals, meal photos, water, workouts, weight, measurements, reminders and settings are stored only in the app's local database on your phone. They are not uploaded anywhere.",
        'Uninstalling the app, or using "Erase all data" in Data & storage, deletes them.',
      ],
    },
    {
      title: 'AI photo analysis (optional)',
      paragraphs: [
        'Only when you tap "Analyze" on a meal photo, that photo (resized) and any note you typed are sent to the Thrumwell AI gateway, which forwards them to Google\'s Gemini API to identify the food and estimate nutrition. Asking for an AI estimate of a typed food works the same way, with only that name and portion sent.',
        'To check that the request comes from the genuine app, Google Play on your phone gives the app a one-time Play Integrity token, which the gateway has Google verify. It tells the gateway whether the app and phone are genuine. It does not include your name, account or food data.',
        'The gateway does not store photos, notes or results, and keeps no record linking requests to you. Google processes the request under its Gemini API terms.',
      ],
    },
    {
      title: 'Adding food by voice (optional)',
      paragraphs: [
        "When you tap the microphone, your phone's own speech recognition turns what you say into text. Thrumwell never records, stores or receives the audio, and matches the text to foods on your phone. Depending on your phone, its speech service (usually Google's) may process the audio online under its own terms.",
      ],
    },
    {
      title: 'Barcode lookup (optional)',
      paragraphs: [
        "When you scan a product that is not already saved on your device, only the barcode number is sent from your phone to Open Food Facts to fetch the product's nutrition label. The result is then saved on your device.",
      ],
    },
    {
      title: 'Health Connect (optional)',
      paragraphs: [
        'If you connect Health Connect, Thrumwell reads steps, distance, active calories burned, exercise sessions and heart rate, only for the permissions you grant. Thrumwell never writes to Health Connect.',
        'Imported data is used only to show your activity and calories out inside the app. It stays on your device, is never sent to the AI gateway or any other server, and is not shared with anyone. You can revoke access at any time in Health Connect.',
      ],
    },
    {
      title: 'Location and activity tracking (optional)',
      paragraphs: [
        'When you start a live walk or run, Thrumwell uses your precise location (GPS) to draw the route and measure distance and pace. Location is used only while a session you started is running, shown by a notification that stays up until you stop it. Thrumwell does not use location in the background otherwise.',
        "Steps during a session come from the phone's step counter (physical activity permission).",
        'Routes, distances and steps are saved only on your device. They are never sent to the AI gateway or any other server, and are not shared with anyone.',
      ],
    },
    {
      title: 'Backups, exports and shared reports',
      paragraphs: [
        'Backups and CSV exports are created only when you ask, and saved only where you choose. A backup can be protected with a password (AES-256-GCM encryption); the password is never stored. Restoring reads a file you pick and adds to, or replaces, the data on this phone.',
        'Report images and PDFs are made on this phone only when you ask, and go only to the app or printer you choose. They leave out your name, and include your weight trend only if you turn that on.',
      ],
    },
    {
      title: 'Home screen widget (optional)',
      paragraphs: [
        "If you add the widget, anyone who can see your home screen can see today's calories left and protein for the profile used last. They stay hidden while that profile has a PIN.",
      ],
    },
    {
      title: 'Permissions',
      paragraphs: [
        'Camera: to photograph meals and scan barcodes. Microphone: to add food by voice, only while the listening panel is open. Location and physical activity: for live walk and run tracking, as above. Notifications: for the reminders you turn on, the live tracking notification and the end of a rest between sets, scheduled on the phone. Alarms & reminders (optional): so those arrive on time. Health Connect: as above. Photos you pick come through the system photo picker, so Thrumwell does not ask for access to your storage.',
      ],
    },
    {
      title: 'Logs',
      paragraphs: [
        'The gateway records request metadata only (time, route, status code, duration, app version and whether the app was verified) for reliability. It never logs photos, notes, food names or results. The app does not log your personal data.',
      ],
    },
  ],
};
