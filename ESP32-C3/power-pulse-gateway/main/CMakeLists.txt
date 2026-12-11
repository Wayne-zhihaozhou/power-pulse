idf_component_register(SRCS "main.c" "wake_on_lan.c"
                       PRIV_REQUIRES esp_wifi esp_netif lwip freertos nvs_flash
                                      esp_timer esp_event
                       INCLUDE_DIRS ".")
