sap.ui.define([
	"sap/ui/core/mvc/Controller",
	"sap/ui/model/json/JSONModel",
	"sap/ui/core/format/DateFormat",
	"sap/m/MessageToast",
	"sap/ui/model/Filter",
	"sap/ui/model/FilterOperator",
	"sap/ui/model/resource/ResourceModel"
], function(Controller, JSONModel, DateFormat, MessageToast, Filter, FilterOperator, ResourceModel) {
	"use strict";

	var PurchaseOrderReportController = Controller.extend("com.po.report.controller.PurchaseOrderReport", {
		/**
		 * 初始化方法：严格按UI5规范初始化i18n
		 */
		onInit: function() {
			this.oView = this.getView();
			this.oViewModel = this.getOwnerComponent().getModel("viewModel");

			// 日期格式化器（不变）
			this.oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
				pattern: "yyyy-MM-dd",
				strictParsing: true
			});

			// 核心：订阅“poModel准备好”的事件，等Component发信号再拿
			var oEventBus = sap.ui.getCore().getEventBus();
			oEventBus.subscribe("poModel", "ready", function(sChannel, sEvent, oData) {
				// 现在poModel一定存在！
				this.oPoModel = oData.model;
				console.log("✅ 控制器收到poModel：", this.oPoModel);

				// 绑定表格+刷新
				this.oView.setModel(this.oPoModel, "tableModel");
				if (this.oPoModel.refresh) {
					this.oPoModel.refresh(true);
				}
			}, this);
		},



		/**
		 * 查询按钮事件（保留i18n + 筛选逻辑正确）
		 */
		onSearch: function() {
			var that = this;
			// 1. 先拿viewModel（控制加载状态）
			var oViewModel = that.getOwnerComponent().getModel("viewModel");
			oViewModel.setProperty("/busy", true);

			try {
				// 2. 获取筛选条件（原有逻辑不变）
				var sPoNumber = that.byId("inpPoNumber").getValue().trim();
				var sVendorName = that.byId("inpVendorName").getValue().trim();
				// 拿到系统自动转换后的日期（比如2026/1/8）
				var sRawStartDate = that.byId("dpStartDate").getValue().trim();
				var sRawEndDate = that.byId("dpEndDate").getValue().trim();

				// ========== 核心修复：统一日期格式为YYYY-MM-DD ==========
				// 定义日期格式化器：把任意格式的日期转成YYYY-MM-DD
				var oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
					pattern: "yyyy-MM-dd",
					strictParsing: true
				});
				// 步骤1：把系统返回的日期（如2026/1/8）转成Date对象
				var oStartDate = sRawStartDate ? oDateFormat.parse(sRawStartDate) : null;
				var oEndDate = sRawEndDate ? oDateFormat.parse(sRawEndDate) : null;
				// 步骤2：把Date对象转回YYYY-MM-DD格式的字符串（补全前导零）
				var sStartDate = oStartDate ? oDateFormat.format(oStartDate) : "";
				var sEndDate = oEndDate ? oDateFormat.format(oEndDate) : "";
				// 打印验证：确认转成了YYYY-MM-DD
				console.log("标准化后开始日期：", sStartDate); // 输出2026-01-08
				console.log("标准化后结束日期：", sEndDate); // 输出2026-03-16

				// 3. 日期校验（原有逻辑不变）
				var bStartValid = sStartDate ? !!that.oDateFormat.parse(sStartDate) : false;
				var bEndValid = sEndDate ? !!that.oDateFormat.parse(sEndDate) : false;
				if (bStartValid && bEndValid && that.oDateFormat.parse(sStartDate) > that.oDateFormat.parse(sEndDate)) {
					sap.m.MessageToast.show("开始日期不能晚于结束日期");
					oViewModel.setProperty("/busy", false);
					return;
				}

				// ========== 核心修复：确保拿到最新的表格模型 ==========
				var oTable = that.byId("poTable");
				// 直接从表格拿绑定的模型（避免时序问题导致this.oPoModel为空）
				var oTableModel = oTable.getModel("tableModel");
				if (!oTableModel) {
					sap.m.MessageToast.show("数据模型未加载完成，请稍等");
					oViewModel.setProperty("/busy", false);
					return;
				}
				// ======================================================

				// 4. 构建筛选器（原有逻辑不变，只是绑定到表格模型）
				var aFilters = [];
				if (sPoNumber) {
					aFilters.push(new sap.ui.model.Filter("poNumber", sap.ui.model.FilterOperator.Contains, sPoNumber));
				}
				if (sVendorName) {
					aFilters.push(new sap.ui.model.Filter("vendorName", sap.ui.model.FilterOperator.Contains, sVendorName));
				}
				// 日期筛选（重点修复：转成Date对象比较）
				var oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
					pattern: "yyyy-MM-dd",
					strictParsing: true
				});
				if (bStartValid) {
					aFilters.push(new sap.ui.model.Filter("createdAt", sap.ui.model.FilterOperator.GE, sStartDate));
					console.log("sStartDate:", sStartDate);
				}
				if (bEndValid) {
					aFilters.push(new sap.ui.model.Filter("createdAt", sap.ui.model.FilterOperator.LE, sEndDate));
					console.log("sEndDate:", sEndDate);
				}

				// ========== 核心修复：筛选时用表格绑定的模型 ==========
				var oTableBinding = oTable.getBinding("items");
				// 多条件筛选必须用Filter包装，指定and: true
				oTableBinding.filter(new sap.ui.model.Filter({
					filters: aFilters,
					and: true // 所有条件同时满足
				}));
				// ======================================================

				// 5. 提示结果（原有逻辑不变）
				var iCount = oTableBinding.getCurrentContexts().length;
				sap.m.MessageToast.show("查询到 " + iCount + " 条数据");
			} catch (e) {
				sap.m.MessageToast.show("查询失败：" + e.message);
			} finally {
				oViewModel.setProperty("/busy", false);
			}
		},

		/**
		 * 重置按钮事件（保留i18n）
		 */
		onReset: function() {
			var that = this;
			// 1. 清空输入框（原有逻辑）
			that.byId("inpPoNumber").setValue("");
			that.byId("inpVendorName").setValue("");
			that.byId("dpStartDate").setValue("");
			that.byId("dpEndDate").setValue("");

			// ========== 核心修复：重置表格筛选 ==========
			var oTable = that.byId("poTable");
			var oTableBinding = oTable.getBinding("items");
			oTableBinding.filter([]); // 清空所有筛选条件
			// ==========================================

			sap.m.MessageToast.show("筛选条件已重置");
		},

		/**
		 * 日期校验方法（规范写法）
		 * @param {string} sDateStr 日期字符串
		 * @returns {boolean} 是否为有效日期
		 */
		_isValidDate: function(sDateStr) {
			if (!sDateStr) {
				return false;
			}
			try {
				var oDate = this.oDateFormat.parse(sDateStr);
				if (oDate === null || isNaN(oDate.getTime())) {
					return false;
				}
				return true;
			} catch (e) {
				return false;
			}
		}
	});

	return PurchaseOrderReportController;
});