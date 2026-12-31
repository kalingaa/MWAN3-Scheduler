# SPDX-License-Identifier: GPL-3.0-only
include $(TOPDIR)/rules.mk

PKG_NAME:=mwan3-scheduler
PKG_VERSION:=0.3.0
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-only
PKGARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
  SECTION:=net
  CATEGORY:=Network
  TITLE:=MWAN3 Scheduler runtime scheduler
  DEPENDS:=+mwan3 +rpcd +ipset +iptables-nft +ucode +ucode-mod-uci +ucode-mod-fs +ucode-mod-ubus
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/conffiles
/etc/config/mwan3_scheduler
endef

define Package/$(PKG_NAME)/install
	$(CP) ./root/* $(1)/
	chmod 755 $(1)/etc/init.d/mwan3-scheduler $(1)/usr/libexec/mwan3-scheduler $(1)/usr/libexec/rpcd/mwan3_scheduler
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
