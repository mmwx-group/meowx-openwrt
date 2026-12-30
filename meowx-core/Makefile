include $(TOPDIR)/rules.mk

# Android、桌面、OpenWrt 和飞牛共用的 meowx-core。按完整提交固定源码。
# 该提交已包含 Miu v3、Mkcloud、同源设备订阅和中继选路，无需再应用 007–009。
PKG_NAME:=meowx-core
PKG_VERSION:=0.7.0
PKG_RELEASE:=1

PKG_SOURCE_PROTO:=git
PKG_SOURCE_URL:=https://github.com/mmwx-group/meowx-core.git
PKG_SOURCE_VERSION:=2cd35c460837d29c7a7505522eaa564467a4bc00
PKG_MIRROR_HASH:=0555aed8a506b76af79a5c501144c924e7b1292ab37ac1cac5b090f2e13d3492

PKG_LICENSE:=GPL-3.0-or-later
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=MeowX

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)
PKG_BUILD_TIME:=$(shell date -u -Iseconds)

GO_PKG:=github.com/metacubex/mihomo
GO_PKG_BUILD_PKG:=github.com/metacubex/mihomo
GO_PKG_LDFLAGS_X:=$(GO_PKG)/constant.Version=meowx-$(PKG_VERSION) $(GO_PKG)/constant.BuildTime=$(PKG_BUILD_TIME)
# 路由器上用不到 Bettbox 带的三种组网出站（EasyTier 光内嵌的 WASM 就有 6.5MB）：去掉后 mipsle 59M → 41M
GO_PKG_TAGS:=with_gvisor,no_easytier,no_tailscale,no_zerotier

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/meowx-core
  SECTION:=net
  CATEGORY:=Network
  TITLE:=MeowX core (mihomo fork)
  URL:=https://github.com/mmwx-group/meowx-core
  DEPENDS:=$(GO_ARCH_DEPENDS) +ca-bundle +ip-full +kmod-inet-diag +kmod-tun
endef

define Package/meowx-core/description
  MeowX proxy core, a fork of mihomo with Miu, AnyTLS + REALITY and Snell v6.
endef

define Build/Prepare
	$(Build/Prepare/Default)
	$(RM) -r $(PKG_BUILD_DIR)/rules/logic_test
endef

define Package/meowx-core/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(GO_PKG_BUILD_BIN_DIR)/mihomo $(1)/usr/bin/meowx-core
endef

$(eval $(call GoBinPackage,meowx-core))
$(eval $(call BuildPackage,meowx-core))
