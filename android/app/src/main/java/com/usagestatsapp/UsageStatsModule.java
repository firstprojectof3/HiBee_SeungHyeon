package com.usagestatsapp;

import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.annotation.NonNull;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.util.Calendar;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class UsageStatsModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
    private static final String MODULE_NAME = "UsageStatsModule";
    private ReactApplicationContext reactContext;
    private UsageStatsManager usageStatsManager;
    private ScheduledExecutorService scheduler;
    private boolean isCollecting = false;

    public UsageStatsModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
        this.reactContext.addLifecycleEventListener(this);
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            usageStatsManager = (UsageStatsManager) reactContext.getSystemService(Context.USAGE_STATS_SERVICE);
        }
    }

    @NonNull
    @Override
    public String getName() {
        return MODULE_NAME;
    }

    @ReactMethod
    public void startCollection(Promise promise) {
        if (isCollecting) {
            promise.resolve(true);
            return;
        }

        if (!isUsageStatsPermissionGranted()) {
            promise.reject("PERMISSION_DENIED", "UsageStats permission is not granted");
            return;
        }

        isCollecting = true;
        
        // 백그라운드에서 주기적으로 수집 (SystemLoadManager 대신 ScheduledExecutorService 사용)
        // 실제 프로덕션에서는 WorkManager나 JobScheduler를 사용하는 것이 좋습니다
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleAtFixedRate(
            new Runnable() {
                @Override
                public void run() {
                    if (isCollecting) {
                        long totalTime = getTotalUsageTimeInternal();
                        sendEvent("usageStatsUpdated", totalTime);
                    }
                }
            },
            0,
            5,
            TimeUnit.SECONDS
        );

        promise.resolve(true);
    }

    @ReactMethod
    public void stopCollection(Promise promise) {
        isCollecting = false;
        if (scheduler != null && !scheduler.isShutdown()) {
            scheduler.shutdown();
        }
        promise.resolve(true);
    }

    @ReactMethod
    public void getTotalUsageTime(Promise promise) {
        if (!isUsageStatsPermissionGranted()) {
            promise.reject("PERMISSION_DENIED", "UsageStats permission is not granted");
            return;
        }

        long totalTime = getTotalUsageTimeInternal();
        // 디버깅: 시간 범위와 결과를 로그로 출력
        android.util.Log.d("UsageStatsModule", "Total usage time: " + totalTime + " ms (" + (totalTime / 1000 / 60) + " minutes)");
        promise.resolve((double) totalTime);
    }

    private long getTotalUsageTimeInternal() {
        if (usageStatsManager == null) {
            return 0;
        }

        Calendar calendar = Calendar.getInstance();
        long endTime = calendar.getTimeInMillis();
        
        // 오늘 0시로 설정
        calendar.set(Calendar.HOUR_OF_DAY, 0);
        calendar.set(Calendar.MINUTE, 0);
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        long startTime = calendar.getTimeInMillis();

        // 디버깅: 시간 범위 출력
        android.util.Log.d("UsageStatsModule", "Querying from " + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new java.util.Date(startTime)) + 
                          " to " + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new java.util.Date(endTime)));

        Map<String, UsageStats> stats = usageStatsManager.queryAndAggregateUsageStats(startTime, endTime);
        
        long totalTime = 0;
        int appCount = 0;
        for (UsageStats usageStats : stats.values()) {
            long appTime = usageStats.getTotalTimeInForeground();
            totalTime += appTime;
            if (appTime > 0) {
                appCount++;
                android.util.Log.d("UsageStatsModule", "App: " + usageStats.getPackageName() + " - " + (appTime / 1000 / 60) + " minutes");
            }
        }
        
        android.util.Log.d("UsageStatsModule", "Total apps: " + appCount + ", Total time: " + (totalTime / 1000 / 60) + " minutes");

        return totalTime;
    }

    @ReactMethod
    public void isUsageStatsPermissionGranted(Promise promise) {
        promise.resolve(isUsageStatsPermissionGranted());
    }

    @ReactMethod
    public void openUsageStatsSettings(Promise promise) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
            promise.resolve(true);
        } catch (Exception e) {
            promise.reject("ERROR", "설정 화면을 열 수 없습니다: " + e.getMessage());
        }
    }

    private boolean isUsageStatsPermissionGranted() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) {
            return false;
        }

        long ts = System.currentTimeMillis();
        UsageStatsManager usageStatsManager = (UsageStatsManager) reactContext.getSystemService(Context.USAGE_STATS_SERVICE);
        List<UsageStats> queryUsageStats = usageStatsManager.queryUsageStats(
            UsageStatsManager.INTERVAL_BEST,
            ts - 1000 * 10,
            ts
        );
        return queryUsageStats != null && !queryUsageStats.isEmpty();
    }

    private void sendEvent(String eventName, long totalTime) {
        WritableMap params = Arguments.createMap();
        params.putDouble("totalTime", totalTime);
        
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit(eventName, params);
    }

    @Override
    public void onHostResume() {
        // 앱이 포그라운드로 돌아올 때
    }

    @Override
    public void onHostPause() {
        // 앱이 백그라운드로 갈 때
    }

    @Override
    public void onHostDestroy() {
        isCollecting = false;
        if (scheduler != null && !scheduler.isShutdown()) {
            scheduler.shutdown();
        }
    }
}

