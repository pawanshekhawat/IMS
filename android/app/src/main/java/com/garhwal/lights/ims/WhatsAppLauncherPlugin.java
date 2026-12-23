package com.garhwal.lights.ims;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WhatsAppLauncher")
public class WhatsAppLauncherPlugin extends Plugin {

    private static final String WHATSAPP_BUSINESS_PKG = "com.whatsapp.w4b";
    private static final String WHATSAPP_NORMAL_PKG = "com.whatsapp";

    private boolean isPackageInstalled(PackageManager pm, String packageName) {
        try {
            pm.getPackageInfo(packageName, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private boolean tryLaunchUri(String uriStr, String targetPackage) {
        if (uriStr == null || uriStr.trim().isEmpty()) return false;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriStr.trim()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (targetPackage != null) {
                intent.setPackage(targetPackage);
            }
            getContext().startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @PluginMethod
    public void openChat(PluginCall call) {
        String httpsUrl = call.getString("url", "");
        String nativeUri = call.getString("nativeUri", "");
        PackageManager pm = getContext().getPackageManager();

        // 1. Prefer WhatsApp Business (com.whatsapp.w4b) over normal WhatsApp
        if (isPackageInstalled(pm, WHATSAPP_BUSINESS_PKG)) {
            if (tryLaunchUri(nativeUri, WHATSAPP_BUSINESS_PKG) || tryLaunchUri(httpsUrl, WHATSAPP_BUSINESS_PKG)) {
                JSObject ret = new JSObject();
                ret.put("openedWith", WHATSAPP_BUSINESS_PKG);
                call.resolve(ret);
                return;
            }
        }

        // 2. Fallback to normal WhatsApp (com.whatsapp) only if Business is not installed
        if (isPackageInstalled(pm, WHATSAPP_NORMAL_PKG)) {
            if (tryLaunchUri(nativeUri, WHATSAPP_NORMAL_PKG) || tryLaunchUri(httpsUrl, WHATSAPP_NORMAL_PKG)) {
                JSObject ret = new JSObject();
                ret.put("openedWith", WHATSAPP_NORMAL_PKG);
                call.resolve(ret);
                return;
            }
        }

        // 3. Fallback to default browser (https://wa.me/...)
        if (tryLaunchUri(httpsUrl, null)) {
            JSObject ret = new JSObject();
            ret.put("openedWith", "browser");
            call.resolve(ret);
            return;
        }

        call.reject("Unable to open WhatsApp Business, WhatsApp, or browser.");
    }
}
