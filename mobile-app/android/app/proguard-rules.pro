# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# JSch resolves its crypto/socket implementations reflectively by class name,
# so obfuscation or shrinking would break SSH at runtime.
-keep class com.jcraft.jsch.** { *; }
-dontwarn com.jcraft.jsch.**
-dontwarn org.bouncycastle.**
-dontwarn org.apache.mina.**
-dontwarn net.i2p.crypto.**
-dontwarn com.jcraft.jzlib.**
-dontwarn org.slf4j.**
-dontwarn javax.naming.**
-dontwarn java.awt.**
