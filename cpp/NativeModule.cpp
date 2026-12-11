#include "NativeModule.h"
namespace facebook::react
{
NativeModule::NativeModule(std::shared_ptr<CallInvoker> jsInvoker) : NativeModuleCxxSpec(std::move(jsInvoker))
{
}
bool NativeModule::ValidMac(jsi::Runtime &rt, std::string input)
{
    return ValidateMACAddr(const_cast<char *>(input.c_str()));
}
bool NativeModule::ValidIp(jsi::Runtime &rt, std::string input)
{
    int valid = DetermineIPVersion(input.c_str());
    return valid == 4 || valid == 6;
}
void NativeModule::SendWOL(jsi::Runtime &rt, std::string mac_addr, std::string ip_addr, std::string port,
                           std::string passwd)
{
    AWakeOnLAN a_wake_on_lan{ip_addr.length() ? const_cast<char *>(ip_addr.c_str()) : nullptr,
                             port.length() ? const_cast<char *>(port.c_str()) : nullptr,
                             mac_addr.length() ? const_cast<char *>(mac_addr.c_str()) : nullptr,
                             passwd.length() ? const_cast<char *>(passwd.c_str()) : nullptr, false};
    a_wake_on_lan.SendMagicPacket();
}
}
