# SPDX-License-Identifier: GPL-3.0-only
include $(TOPDIR)/rules.mk

PKG_NAME:=mwan3-scheduler
PKG_VERSION:=0.1.0
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-only
PKGARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
  SECTION:=net
  CATEGORY:=Network
  TITLE:=MWAN3 Scheduler simulation support
  DEPENDS:=+mwan3 +rpcd
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/conffiles
/etc/config/mwan3_scheduler
endef

define Package/$(PKG_NAME)/install
	$(CP) ./root/* $(1)/
	chmod 755 $(1)/usr/libexec/rpcd/mwan3_scheduler
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
