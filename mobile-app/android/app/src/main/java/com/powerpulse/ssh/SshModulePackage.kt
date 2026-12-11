package com.powerpulse.ssh

import com.powerpulse.specs.NativeSshSpec
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class SshModulePackage : BaseReactPackage() {

    override fun getModule(
        name: String,
        reactContext: ReactApplicationContext,
    ): NativeModule? =
        if (name == NativeSshSpec.NAME) SshModule(reactContext) else null

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
        ReactModuleInfoProvider {
            mapOf(
                NativeSshSpec.NAME to ReactModuleInfo(
                    NativeSshSpec.NAME,
                    SshModule::class.java.name,
                    false,
                    false,
                    false,
                    true,
                ),
            )
        }
}
