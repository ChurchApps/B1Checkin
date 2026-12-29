# B1 Church Checkin

> B1 Church Checkin is an Android app companion for the church management software B1.church. It's for use on self-checkin tablets at churches that prints name labels and parent pickup slips with unique id codes to ensure children are matched with the correct parents. Visit <a href="https://b1.church/">B1.church</a> to learn more.

## Self-hosting and offline arrivals

See [the kiosk deployment guide](SELFHOST.md) for a LAN installation, local SQLite tests and staffed arrivals during an outage.

## Printers

| Printer | How it is found |
| --- | --- |
| Brother QL with WiFi or Ethernet | Network scan, or by IP address |
| Zebra ZPL printers | Network scan, or by IP address |
| Other network label printers that understand ZPL or TSPL (203 or 300 dpi) | By IP address |
| Network receipt printers that understand ESC/POS (80 mm) | By IP address |

Labels are 3.5 × 1.1 inches. Calibrate a ZPL or TSPL printer to its labels before use. Printers entered by IP address must accept raw printing on port 9100.

## Preview

<div style="display: flex;gap: 10px;">
    <img style="width: 25%;" src="https://github.com/ChurchApps/B1Checkin/assets/1447203/f1d9e5e3-0a43-4566-88d5-ed094f862732">
    <img style="width: 25%;" src="https://github.com/ChurchApps/B1Checkin/assets/1447203/c0d6aa1c-8957-4096-9e5e-80f429873a31">
</div>

## Get Involved

### 🤝 Help Support Us

The only reason this program is free is because of the generous support from users. If you want to support us to keep this free, please head over to [ChurchApps](https://churchapps.org/partner) or [sponsor us on GitHub](https://github.com/sponsors/ChurchApps/). Thank you so much!

### 🏘️ Join the Community

We have a great community for end-users on [Facebook](https://www.facebook.com/churchapps.org). It's a good way to ask questions, get tips and follow new updates. Come join us!

### ⚠️ Report an Issue

If you discover an issue or have a feature request, simply submit it to our [issues log](https://github.com/ChurchApps/ChurchAppsSupport/issues). Don't be shy, that's how the program gets better.

### 💬 Join us on Slack

If you would like to contribute in any way, head over to our [Slack Channel](https://join.slack.com/t/livechurchsolutions/shared_invite/zt-i88etpo5-ZZhYsQwQLVclW12DKtVflg) and introduce yourself. We'd love to hear from you.

### 🏗️ Start Coding

If you'd like to set up the project locally, see our [development guide](https://churchapps.org/dev). The short version is:

1. **Install** the dependencies with: `yarn install --immutable`
2. **Configure** - Copy `dotenv.sample.txt` to `.env` and choose which servers to use. Restart Metro with `yarn start --clear` after changing it.
3. **Start React Native** - Run `yarn start` to start the React Native server.
4. **Install Android App** - In Android Studio open the /android folder and click the run button to install the app on your device. It will initially load with the logo missing, you need to connect it to the ReactNative server.
5. **Connect App to React Native** - Either shake the device or run `adb shell input keyevent 82` to open the developer menu. Go to settings, Debug server host and enter YourIP:8081. Restart the app and it should work properly.

### Connect Debugger

To debug within VSCode, set breakpoints like normal, then:

1. Click on the Run and Debug tab on the left of VSCode.
2. Click the Play button with the Attach to packager option
3. From the Metro command prompt window, press the D button to start debugging.
4. The program will now pause at your breakpoints.

## Release build

Android and Amazon release builds run locally by default (`yarn build:android:eas` / `yarn build:amazon:eas` still build on EAS if preferred); iOS always uses EAS Build.

1. **One-time:** download the release keystore from EAS — run `npx eas-cli credentials -p android` and choose "credentials.json: Download credentials from EAS". This writes `credentials.json` (gitignored) at the repo root; release builds are signed from it automatically.
2. Increment the version number in android/app/build.gradle (and keep package.json/app.json in sync). When native code changed since the last store build, also raise `runtimeVersion` in app.json and `expo_runtime_version` in android/app/src/main/res/values/strings.xml
3. Run `yarn build:android` — Google Play bundle at `android/app/build/outputs/bundle/release/app-release.aab`
4. Run `yarn build:amazon` — Amazon apk at `android/app/build/outputs/apk/release/app-release.apk`
5. Upload to the store consoles, or submit via `npx eas-cli submit -p android --path <file>`.

`yarn publish:stores` bumps the version and ships through EAS. The procedure is `/publish-app-stores b1checkin`.
