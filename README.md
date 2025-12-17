# UsageStatsApp

React Native를 사용한 안드로이드 스마트폰 사용 통계 수집 앱입니다.

## 기능

- 안드로이드 UsageStats API를 사용하여 사용자의 스마트폰 사용 시간 수집
- 백그라운드에서 주기적으로 데이터 수집
- 사용자 동의 팝업을 통한 권한 요청
- 실시간 사용 시간 표시

## 요구사항

- Node.js 16 이상
- React Native 0.72.6
- Android Studio
- Android SDK (API 23 이상)

## 설치 및 실행

1. 의존성 설치:
```bash
npm install
```

2. Android Studio에서 프로젝트 열기:
   - Android Studio 실행
   - `File > Open` 선택
   - `android` 폴더 선택

3. Android 에뮬레이터 실행:
   - Android Studio의 AVD Manager에서 에뮬레이터 생성 및 실행
   - 또는 연결된 실제 기기 사용

4. Metro 번들러 실행 (터미널 1):
```bash
npm start
```

5. Android 앱 빌드 및 실행 (터미널 2):
```bash
npm run android
```

또는

```bash
npx react-native run-android
```

**참고**: 첫 빌드는 시간이 오래 걸릴 수 있습니다 (Gradle 의존성 다운로드 포함).

## 권한 설정

앱을 처음 실행하면 사용 통계 권한을 요청하는 팝업이 표시됩니다. 
"설정으로 이동" 버튼을 클릭하여 안드로이드 설정 화면에서 "UsageStatsApp"에 권한을 허용해야 합니다.

설정 경로: 설정 > 앱 > 사용 통계 접근 권한 > UsageStatsApp

## 주의사항

- 이 앱은 안드로이드에서만 동작합니다.
- UsageStats 권한은 특별 권한이므로 사용자가 수동으로 설정에서 허용해야 합니다.
- 백그라운드 수집은 배터리 최적화를 위해 ScheduledExecutorService를 사용합니다.

