# Top-level CMakeLists for ESP-IDF v6.1.1（参考 C:\0_CODE\esp32s3_demo 工程骨架）
# 下列样板代码必须按此顺序出现，cmake 才能正确工作。
# "main" 组件目录会被 ESP-IDF 构建系统自动发现。
cmake_minimum_required(VERSION 3.22)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
# 精简构建：只编译最小组件集合 + main + 其依赖
idf_build_set_property(MINIMAL_BUILD ON)
project(power_pulse_gateway)
