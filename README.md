# Robo Race / Grand Prix

`index.html` is the public live standings screen. `admin9235.html` is the race-control page.

## Race flow

1. Sign in at `admin9235.html` with the Firebase race-control account.
2. Enter 10–14 team names, one per line, and save the starting grid.
3. Start the race, then enter each bot's completed laps and total race time. Press **UPDATE** on that row to publish the timing.
4. The public screen recalculates positions by laps completed, then by lower total time. Firebase updates the index page live.

## Firebase

The app uses the `roboracce` Firebase project supplied for this build and stores data at `live/f1/current`. The Firebase Authentication user must have email `batman@roboracce.firebaseapp.com` and use the admin ID `batman` on the sign-in form. Create that user in Firebase Authentication before using race control.

Publish `database.rules.json` to the `roboracce` Realtime Database. The rule makes race data readable by the public display and restricts writes to the configured admin account. The web config is in `firebase-config.js`.

Serve this folder over HTTP or HTTPS (for example, with VS Code Live Server). Opening the files directly with `file://` will not load Firebase.
