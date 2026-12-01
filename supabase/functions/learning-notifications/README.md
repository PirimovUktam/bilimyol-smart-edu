# Learning push delivery

The web client uses a VAPID subscription. Android and iOS use FCM, with APNs on
iOS. Learners opt in from Profile on each device. The account reminder switch
controls scheduled delivery across enrolled devices. An explicit test
notification only targets the device that requested it.

The schedule checks the existing daily time goal between 19:00 and 21:00
Asia/Tashkent. Already delivered, stale, disabled and goal-complete
registrations are skipped. A published in-progress lesson is resumed when
available. Otherwise the notification opens the selected course roadmap, where
prerequisites are evaluated. IDs and the intended account are validated again by
both clients.

## Deployment

1. Apply the migration containing the `learning_push_devices` table and deploy
   `learning-notifications`. This endpoint verifies the Supabase user token for
   device actions and uses a dedicated secret for the cron action. Keep its
   `verify_jwt = false` setting so cron can authenticate with that secret.
2. Set `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_PRIVATE_KEY` in Supabase Edge
   secrets. Give Vercel the same public key as `VITE_WEB_PUSH_PUBLIC_KEY`, then
   build the web app. Keep the VAPID identity stable for existing subscriptions.
3. Set `FCM_SERVICE_ACCOUNT_JSON` in Supabase Edge secrets with the Firebase
   sender account for the mobile app project. Grant it permission to send FCM
   messages. Configure the public Firebase options in the Flutter build as
   described in [mobile/README.md](../../../mobile/README.md). For iOS,
   configure APNs for the app in Firebase and sign the build with the matching
   Apple team.
4. Add Vault entries named `learning_push_dispatch_url` and
   `learning_push_dispatch_secret`. The URL is the project's
   `/functions/v1/learning-notifications` endpoint. The secret must match the
   Edge secret `LEARNING_PUSH_DISPATCH_SECRET`. Store private keys and dispatch
   credentials outside Git.
5. On each device, enable notifications in Profile, send a test, and tap it with
   the app open, backgrounded, and closed normally. Verify the exact route,
   course, and lesson. For Safari on iPhone, first install the site to the Home
   Screen. Production Android builds must include public Supabase and Firebase
   options.

The scheduled job does nothing when either Vault entry is absent. To pause
delivery, disable the named cron job. Device registration and the test action
are independent of the job.
