// ==================== 多画布技能树管理系统 - 无限画布版（关联高亮增强版） ====================
class SkillTreeManager {
    constructor() {
        // 核心数据：多画布管理
        this.canvasData = {}; // 格式：{ canvasId: { name: '画布名称', skills: [] }, ... }
        this.currentCanvasId = ''; // 当前激活的画布ID
        this.canvas = document.getElementById('skillCanvas');
        this.selectedSkill = null;
        
        // 多选功能支持
        this.selectedSkills = new Set(); // 存储多个选中的技能ID
        this.isMultiSelectMode = false; // Ctrl键多选模式
        
        // 画布拖拽相关
        this.isDraggingSkill = false;
        this.draggedSkillId = null;
        this.dragOffset = { x: 0, y: 0 };
        this.isBatchDragging = false;
        this.batchDragOrigins = null;
        this.batchDragAnchor = null;
        this.didDragSkill = false;
        this.dragStartPos = null;

        // 空格+左键平移画布
        this.isSpacePressed = false;
        this.isPanning = false;
        this.panStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
        
        // 缩放因子（画布 CSS transform 缩放，0.1-2倍）
        this.scaleFactor = 1;
        this.minZoom = 0.1;
        this.maxZoom = 2;
        this.canvasSize = 5000;
        // 基础尺寸（节点固定渲染尺寸，由画布缩放统一放大缩小）
        this.baseSizes = {
            nodeWidth: 120,
            nodeHeight: 140,
            iconSize: 32,
            fontSize: 14,
            starSize: 18,
            lineWidth: 2
        };
        // 核心配置：最多父级数量
        this.maxParentCount = 4;

        // 关联高亮状态
        this.highlightMode = true; // 默认开启关联高亮
        this.highlightedSkills = new Set(); // 存储高亮显示的技能ID
        this.hoveredSkill = null; // 当前鼠标悬停的技能

        // 扩展技能图标库（40+预设图标）
        this.skillIcons = [
            '🎯', '🌟', '🔥', '⚡', '💡', '❤️', '💪', '🎨', '🎵', '🎮',
            '📝', '📚', '🧮', '🧪', '🧑‍💻', '🧑‍🏫', '🧑‍🍳', '🧑‍🔧', '🧑‍🚒', '🧑‍⚕️',
            '🧑‍✈️', '🧑‍🚀', '🧑‍🌾', '🧑‍🎨', '🧑‍🎤', '🧑‍🎓', '🧑‍🏭', '🧑‍💼', '🧑‍🔬', '🧑‍🩹',
            '🧑‍🍼', '🧹', '🧺', '🧻', '🛠️', '🛡️', '📸', '📹', '🎙️', '📊',
            '📈', '📉', '🔍', '🔧', '🔨', '⚙️', '🪛', '🧰', '🗺️'
        ];
        
        // 等级配置
        this.levelConfig = [
            { stars: 0, name: '未入门', min: 0, max: 0 },
            { stars: 1, name: '初级', min: 1, max: 1 },
            { stars: 2, name: '中级', min: 2, max: 2 },
            { stars: 3, name: '高级', min: 3, max: 3 },
            { stars: 4, name: '专家', min: 4, max: 4 },
            { stars: 5, name: '大师', min: 5, max: 5 }
        ];
        
        // 初始化流程
        this.initializeEventListeners();
        this.loadCanvasData(); // 加载多画布数据
        this.ensureDefaultCanvas(); // 确保有默认画布
        this.switchCanvas(this.currentCanvasId); // 切换到当前画布
        this.updateStatistics();
        this.bindLevelSliderEvent();
        this.bindCanvasZoomEvents();
        this.initIconSelect();
        this.initParentSelectors(); // 初始化4个父级选择框
        this.updateCanvasSelector(); // 更新画布选择下拉框

        // 初始化关联高亮功能
        this.initHighlightControls();
        this.initQuickActions();
        this.initSelectionBox();
        this.initCanvasPanning();
        this.applyCanvasZoom();

        // ========== 修复节点不可见：初始化画布滚动位置 ==========
        const canvasContainer = document.getElementById('canvasContainer');
        if (canvasContainer) {
            canvasContainer.scrollLeft = 0;
            canvasContainer.scrollTop = 0;
        }
        // 强制重置视图（确保缩放和位置正确）
        this.resetView();
    }

    // ==================== 画布管理核心方法 ====================
    /**
     * 确保存在默认画布
     */
    ensureDefaultCanvas() {
        const canvasIds = Object.keys(this.canvasData);
        if (canvasIds.length === 0) {
            // 创建默认画布
            const defaultCanvasId = 'canvas_' + Date.now();
            this.canvasData[defaultCanvasId] = {
                name: '默认画布',
                skills: []
            };
            this.currentCanvasId = defaultCanvasId;
            this.saveCanvasData();
        } else {
            // 使用第一个画布作为当前画布（如果未设置）
            if (!this.currentCanvasId || !this.canvasData[this.currentCanvasId]) {
                this.currentCanvasId = canvasIds[0];
            }
        }
        // 更新当前画布名称显示
        this.updateCurrentCanvasName();
    }

    /**
     * 加载本地存储的多画布数据
     */
    loadCanvasData() {
        const savedData = localStorage.getItem('multiCanvasSkillTreeData');
        if (!savedData) {
            this.canvasData = {};
            this.currentCanvasId = '';
            return;
        }

        try {
            const parsedData = JSON.parse(savedData);
            this.canvasData = parsedData.canvasData || {};
            this.currentCanvasId = parsedData.currentCanvasId || '';
            
            // 兼容旧数据，确保每个画布的父级最多4个
            Object.keys(this.canvasData).forEach(canvasId => {
                const canvas = this.canvasData[canvasId];
                if (canvas.skills && Array.isArray(canvas.skills)) {
                    canvas.skills = canvas.skills.map(skill => {
                        let parentIds = [];
                        if (skill.parentId && !skill.parentIds) {
                            parentIds = [skill.parentId];
                        } else if (skill.parentIds) {
                            parentIds = Array.isArray(skill.parentIds) ? skill.parentIds : [skill.parentIds];
                        }
                        return {
                            ...skill,
                            parentIds: parentIds.slice(0, this.maxParentCount), // 最多4个父级
                            level: skill.level || 0,
                            icon: skill.icon || '🎯',
                            x: skill.x || 200, // 修复：默认x坐标改为200（可视区域）
                            y: skill.y || 200, // 修复：默认y坐标改为200（可视区域）
                            completed: skill.completed || (skill.level >= 5)
                        };
                    });
                }
            });
        } catch (e) {
            console.error('加载画布数据失败：', e);
            this.canvasData = {};
            this.currentCanvasId = '';
        }
    }

    /**
     * 保存多画布数据到本地存储
     */
    saveCanvasData() {
        const saveData = {
            canvasData: this.canvasData,
            currentCanvasId: this.currentCanvasId
        };
        localStorage.setItem('multiCanvasSkillTreeData', JSON.stringify(saveData));
    }

    /**
     * 获取当前画布的技能数据
     */
    getCurrentSkills() {
        if (!this.canvasData[this.currentCanvasId]) {
            return [];
        }
        return this.canvasData[this.currentCanvasId].skills || [];
    }

    /**
     * 设置当前画布的技能数据
     */
    setCurrentSkills(skills) {
        if (!this.canvasData[this.currentCanvasId]) {
            this.canvasData[this.currentCanvasId] = { name: '未命名画布', skills: [] };
        }
        this.canvasData[this.currentCanvasId].skills = skills;
        this.saveCanvasData();
    }

    /**
     * 创建新画布
     */
    createNewCanvas() {
        const canvasId = 'canvas_' + Date.now();
        const canvasName = `画布${Object.keys(this.canvasData).length + 1}`;
        
        // 添加新画布
        this.canvasData[canvasId] = {
            name: canvasName,
            skills: []
        };
        
        // 切换到新画布
        this.switchCanvas(canvasId);
        
        // 保存并更新UI
        this.saveCanvasData();
        this.updateCanvasSelector();
        this.updateCurrentCanvasName();
        
        // 提示信息
        this.showUnlockNotification({ name: canvasName, level: 0 }, `${canvasName} 创建成功！`);
    }

    /**
     * 切换画布
     */
    switchCanvas(canvasId) {
        if (!this.canvasData[canvasId]) return;
        
        this.currentCanvasId = canvasId;
        this.selectedSkill = null;
        this.selectedSkills.clear();
        this.highlightedSkills.clear();
        this.hoveredSkill = null;
        
        // 清空技能信息面板
        this.clearSkillInfo();
        
        // 重新渲染技能树
        this.renderSkillTree();
        
        // 更新统计信息
        this.updateStatistics();
        
        // 保存并更新UI
        this.saveCanvasData();
        this.updateCurrentCanvasName();

        // 修复：切换画布后滚动到左上角
        const canvasContainer = document.getElementById('canvasContainer');
        if (canvasContainer) {
            canvasContainer.scrollLeft = 0;
            canvasContainer.scrollTop = 0;
        }
    }

    /**
     * 重命名画布
     */
    renameCanvas(newName) {
        if (!this.currentCanvasId || !newName.trim()) return;
        
        this.canvasData[this.currentCanvasId].name = newName.trim();
        this.saveCanvasData();
        this.updateCanvasSelector();
        this.updateCurrentCanvasName();
        
        this.showUnlockNotification({ name: newName, level: 0 }, `画布已重命名为：${newName}`);
    }

    /**
     * 删除当前画布
     */
    deleteCurrentCanvas() {
        const canvasCount = Object.keys(this.canvasData).length;
        if (canvasCount <= 1) {
            alert('❌ 至少保留一个画布，无法删除！');
            return;
        }
        
        const canvasName = this.canvasData[this.currentCanvasId].name;
        if (!confirm(`⚠️ 确定要删除画布「${canvasName}」吗？此操作不可恢复！`)) return;
        
        // 删除当前画布
        delete this.canvasData[this.currentCanvasId];
        
        // 切换到第一个可用画布
        const remainingCanvasIds = Object.keys(this.canvasData);
        this.currentCanvasId = remainingCanvasIds[0];
        
        // 保存并更新UI
        this.saveCanvasData();
        this.switchCanvas(this.currentCanvasId);
        this.updateCanvasSelector();
        this.updateCurrentCanvasName();
        
        this.showUnlockNotification({ name: canvasName, level: 0 }, `画布「${canvasName}」已删除`);
    }

    /**
     * 更新画布选择下拉框
     */
    updateCanvasSelector() {
        const selector = document.getElementById('canvasSelector');
        if (!selector) return;
        
        selector.innerHTML = '';
        const canvasIds = Object.keys(this.canvasData);
        
        canvasIds.forEach(canvasId => {
            const canvas = this.canvasData[canvasId];
            const option = document.createElement('option');
            option.value = canvasId;
            option.textContent = canvas.name;
            if (canvasId === this.currentCanvasId) {
                option.selected = true;
            }
            selector.appendChild(option);
        });
    }

    /**
     * 更新当前画布名称显示
     */
    updateCurrentCanvasName() {
        const nameElement = document.getElementById('currentCanvasName');
        if (!nameElement || !this.canvasData[this.currentCanvasId]) return;
        
        nameElement.textContent = `当前画布：${this.canvasData[this.currentCanvasId].name}`;
    }

    // ==================== 关联高亮功能初始化 ====================
    /**
     * 初始化关联高亮控制
     */
    initHighlightControls() {
        // 切换高亮模式按钮
        const toggleBtn = document.getElementById('toggleHighlightBtn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                this.highlightMode = !this.highlightMode;
                toggleBtn.textContent = this.highlightMode ? '关闭高亮模式' : '开启高亮模式';
                
                if (!this.highlightMode) {
                    this.clearHighlight();
                }
                
                this.showUnlockNotification(
                    { name: '高亮模式', level: 0 },
                    `关联高亮模式已${this.highlightMode ? '开启' : '关闭'}`
                );
            });
        }

        // 关闭高亮提示框
        const closeTooltipBtn = document.getElementById('closeHighlightTooltip');
        if (closeTooltipBtn) {
            closeTooltipBtn.addEventListener('click', () => {
                this.hideHighlightTooltip();
            });
        }

        // 更新关联技能统计
        this.updateRelatedSkillsCount();
    }

    /**
     * 初始化快捷操作按钮
     */
    initQuickActions() {
        const bindQuickAction = (id, callback) => {
            const btn = document.getElementById(id);
            if (btn) btn.addEventListener('click', callback);
        };

        bindQuickAction('quickEditBtn', () => {
            if (this.selectedSkill) {
                this.editSkill(this.selectedSkill);
            } else if (this.selectedSkills.size === 1) {
                const skillId = Array.from(this.selectedSkills)[0];
                this.editSkill(skillId);
            } else {
                alert('请先选择一个技能');
            }
        });

        bindQuickAction('quickUpgradeBtn', () => {
            if (this.selectedSkill) {
                this.upgradeSkill(this.selectedSkill);
            } else if (this.selectedSkills.size === 1) {
                const skillId = Array.from(this.selectedSkills)[0];
                this.upgradeSkill(skillId);
            } else {
                alert('请先选择一个技能');
            }
        });

        bindQuickAction('quickDeleteBtn', () => {
            if (this.selectedSkill) {
                this.deleteSkill(this.selectedSkill);
            } else if (this.selectedSkills.size === 1) {
                const skillId = Array.from(this.selectedSkills)[0];
                this.deleteSkill(skillId);
            } else if (this.selectedSkills.size > 1) {
                if (confirm(`确定要删除选中的 ${this.selectedSkills.size} 个技能吗？`)) {
                    this.selectedSkills.forEach(skillId => {
                        this.deleteSkill(skillId);
                    });
                    this.selectedSkills.clear();
                }
            } else {
                alert('请先选择要删除的技能');
            }
        });

        bindQuickAction('highlightRelatedBtn', () => {
            if (this.selectedSkill) {
                this.highlightRelatedSkills(this.selectedSkill);
            } else if (this.selectedSkills.size === 1) {
                const skillId = Array.from(this.selectedSkills)[0];
                this.highlightRelatedSkills(skillId);
            } else {
                alert('请先选择一个技能来查看关联');
            }
        });

        // 信息面板折叠按钮
        const toggleInfoBtn = document.getElementById('toggleInfoPanel');
        if (toggleInfoBtn) {
            toggleInfoBtn.addEventListener('click', () => {
                const infoPanel = document.getElementById('skillInfo');
                infoPanel.classList.toggle('collapsed');
                toggleInfoBtn.textContent = infoPanel.classList.contains('collapsed') ? '▶' : '◀';
            });
        }
    }

    /**
     * 初始化框选功能
     */
    initSelectionBox() {
        this.isSelecting = false;
        this.selectionStart = { x: 0, y: 0 };
        this.selectionBox = document.getElementById('selectionBox');
        this.canvasContainer = document.getElementById('canvasContainer');
        this.canvasScaler = document.getElementById('canvasScaler');

        if (!this.selectionBox || !this.canvasContainer) return;

        const isCanvasBlank = (target) => {
            if (!target) return false;
            return target === this.canvasContainer
                || target === this.canvas
                || target === this.canvasScaler
                || target.classList?.contains('connection-line');
        };

        // 鼠标按下开始框选（空格按下时改为平移，不框选）
        this.canvasContainer.addEventListener('mousedown', (e) => {
            if (this.isSpacePressed || this.isPanning || e.button !== 0) return;
            if (!isCanvasBlank(e.target)) return;

            e.preventDefault();
            // 未按 Ctrl/Meta 时清空已有选中；按住时累加选中
            if (!(e.ctrlKey || e.metaKey)) {
                this.selectedSkills.clear();
                this.selectedSkill = null;
                this.renderSkillTree();
            }
            this.startSelection(e);
        });

        // 鼠标移动更新框选
        document.addEventListener('mousemove', (e) => {
            if (this.isSelecting) {
                this.updateSelection(e);
            }
        });

        // 鼠标抬起结束框选
        document.addEventListener('mouseup', () => {
            if (this.isSelecting) {
                this.endSelection();
            }
        });
    }

    /**
     * 初始化空格+左键平移画布
     */
    initCanvasPanning() {
        this.canvasContainer = this.canvasContainer || document.getElementById('canvasContainer');
        if (!this.canvasContainer) return;

        const isEditableTarget = (target) => {
            if (!target) return false;
            const tag = target.tagName;
            return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
        };

        document.addEventListener('keydown', (e) => {
            if (e.code !== 'Space' && e.key !== ' ') return;
            if (isEditableTarget(e.target)) return;
            if (this.isSpacePressed) {
                e.preventDefault();
                return;
            }
            e.preventDefault();
            this.isSpacePressed = true;
            this.canvasContainer.classList.add('space-pan-ready');
        });

        document.addEventListener('keyup', (e) => {
            if (e.code !== 'Space' && e.key !== ' ') return;
            this.isSpacePressed = false;
            this.canvasContainer.classList.remove('space-pan-ready');
            if (this.isPanning) {
                this.stopPanning();
            }
        });

        // 窗口失焦时重置空格状态，避免卡住
        window.addEventListener('blur', () => {
            this.isSpacePressed = false;
            this.canvasContainer.classList.remove('space-pan-ready');
            if (this.isPanning) {
                this.stopPanning();
            }
        });

        this.canvasContainer.addEventListener('mousedown', (e) => {
            if (!this.isSpacePressed || e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            this.startPanning(e);
        }, true);

        document.addEventListener('mousemove', (e) => {
            if (this.isPanning) {
                this.updatePanning(e);
            }
        });

        document.addEventListener('mouseup', () => {
            if (this.isPanning) {
                this.stopPanning();
            }
        });
    }

    startPanning(e) {
        this.isPanning = true;
        this.isSelecting = false;
        if (this.selectionBox) {
            this.selectionBox.style.display = 'none';
        }
        this.panStart = {
            x: e.clientX,
            y: e.clientY,
            scrollLeft: this.canvasContainer.scrollLeft,
            scrollTop: this.canvasContainer.scrollTop
        };
        this.canvasContainer.classList.add('is-panning');
        this.canvasContainer.classList.remove('space-pan-ready');
    }

    updatePanning(e) {
        if (!this.isPanning) return;
        const dx = e.clientX - this.panStart.x;
        const dy = e.clientY - this.panStart.y;
        this.canvasContainer.scrollLeft = this.panStart.scrollLeft - dx;
        this.canvasContainer.scrollTop = this.panStart.scrollTop - dy;
    }

    stopPanning() {
        this.isPanning = false;
        this.canvasContainer.classList.remove('is-panning');
        if (this.isSpacePressed) {
            this.canvasContainer.classList.add('space-pan-ready');
        }
    }

    /**
     * 开始框选
     */
    startSelection(e) {
        this.isSelecting = true;
        const rect = this.canvasContainer.getBoundingClientRect();
        const scrollLeft = this.canvasContainer.scrollLeft;
        const scrollTop = this.canvasContainer.scrollTop;
        
        this.selectionStart = {
            x: e.clientX - rect.left + scrollLeft,
            y: e.clientY - rect.top + scrollTop
        };
        
        this.selectionBox.style.left = `${this.selectionStart.x}px`;
        this.selectionBox.style.top = `${this.selectionStart.y}px`;
        this.selectionBox.style.width = '0';
        this.selectionBox.style.height = '0';
        this.selectionBox.style.display = 'block';
    }

    /**
     * 更新框选区域
     */
    updateSelection(e) {
        if (!this.isSelecting) return;
        
        const rect = this.canvasContainer.getBoundingClientRect();
        const scrollLeft = this.canvasContainer.scrollLeft;
        const scrollTop = this.canvasContainer.scrollTop;
        
        const currentX = e.clientX - rect.left + scrollLeft;
        const currentY = e.clientY - rect.top + scrollTop;
        
        const width = currentX - this.selectionStart.x;
        const height = currentY - this.selectionStart.y;
        
        this.selectionBox.style.width = `${Math.abs(width)}px`;
        this.selectionBox.style.height = `${Math.abs(height)}px`;
        this.selectionBox.style.left = `${width < 0 ? currentX : this.selectionStart.x}px`;
        this.selectionBox.style.top = `${height < 0 ? currentY : this.selectionStart.y}px`;
    }

    /**
     * 结束框选
     */
    endSelection() {
        if (!this.isSelecting) return;

        // 先用样式尺寸计算选区（display:none 后 getBoundingClientRect 会变成 0）
        const selLeft = parseFloat(this.selectionBox.style.left) || 0;
        const selTop = parseFloat(this.selectionBox.style.top) || 0;
        const selWidth = parseFloat(this.selectionBox.style.width) || 0;
        const selHeight = parseFloat(this.selectionBox.style.height) || 0;

        this.isSelecting = false;
        this.selectionBox.style.display = 'none';

        // 点击空白（几乎无拖动）不改变选中
        if (selWidth < 3 && selHeight < 3) return;

        const selection = {
            left: selLeft,
            top: selTop,
            right: selLeft + selWidth,
            bottom: selTop + selHeight
        };

        const canvasRect = this.canvasContainer.getBoundingClientRect();
        const scrollLeft = this.canvasContainer.scrollLeft;
        const scrollTop = this.canvasContainer.scrollTop;

        const skills = this.getCurrentSkills();
        let added = false;

        skills.forEach(skill => {
            const node = this.canvas?.querySelector(`[data-skill-id="${skill.id}"]`);
            if (!node) return;

            const nodeRect = node.getBoundingClientRect();
            const nodeCanvasPos = {
                left: nodeRect.left - canvasRect.left + scrollLeft,
                top: nodeRect.top - canvasRect.top + scrollTop,
                right: nodeRect.right - canvasRect.left + scrollLeft,
                bottom: nodeRect.bottom - canvasRect.top + scrollTop
            };

            // 相交即选中（比完全包含更易用）
            const intersects = !(
                nodeCanvasPos.right < selection.left ||
                nodeCanvasPos.left > selection.right ||
                nodeCanvasPos.bottom < selection.top ||
                nodeCanvasPos.top > selection.bottom
            );

            if (intersects) {
                this.selectedSkills.add(skill.id);
                added = true;
            }
        });

        if (added) {
            if (this.selectedSkills.size === 1) {
                this.selectedSkill = Array.from(this.selectedSkills)[0];
            } else {
                this.selectedSkill = null;
            }
            this.renderSkillTree();
            this.updateStatistics();
        }
    }

    /**
     * 切换技能选择状态
     */
    toggleSkillSelection(skillId, additive = false) {
        if (!additive) {
            this.selectedSkills.clear();
            this.selectedSkill = skillId;
            this.selectedSkills.add(skillId);
        } else if (this.selectedSkills.has(skillId)) {
            this.selectedSkills.delete(skillId);
            if (this.selectedSkill === skillId) {
                this.selectedSkill = this.selectedSkills.size
                    ? Array.from(this.selectedSkills)[0]
                    : null;
            }
        } else {
            this.selectedSkills.add(skillId);
            this.selectedSkill = skillId;
        }

        this.renderSkillTree();
    }

    // ==================== 关联高亮核心功能 ====================
    /**
     * 高亮显示关联技能
     */
    highlightRelatedSkills(skillId) {
        if (!this.highlightMode) return;
        
        this.clearHighlight();
        this.highlightedSkills.clear();
        
        const skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === skillId);
        if (!skill) return;
        
        // 添加当前技能
        this.highlightedSkills.add(skillId);
        
        // 查找父级技能
        const parentIds = skill.parentIds || [];
        parentIds.forEach(parentId => {
            if (parentId) {
                this.highlightedSkills.add(parentId);
            }
        });
        
        // 查找子级技能
        skills.forEach(s => {
            if (s.parentIds && s.parentIds.includes(skillId)) {
                this.highlightedSkills.add(s.id);
            }
        });
        
        // 更新显示
        this.updateHighlight();
        
        // 显示关联技能提示框
        this.showHighlightTooltip(skill);
    }

    /**
     * 更新高亮显示
     */
    updateHighlight() {
        // 更新技能节点高亮
        document.querySelectorAll('.skill-node').forEach(node => {
            const skillId = node.dataset.skillId;
            if (this.highlightedSkills.has(skillId)) {
                node.classList.add('related-highlight');
            } else {
                node.classList.remove('related-highlight');
            }
        });
        
        // 更新连接线高亮
        document.querySelectorAll('.connection-line').forEach(line => {
            line.classList.remove('related-highlight');
        });
        
        // 更新关联技能数量统计
        this.updateRelatedSkillsCount();
    }

    /**
     * 清除所有高亮
     */
    clearHighlight() {
        this.highlightedSkills.clear();
        
        document.querySelectorAll('.skill-node').forEach(node => {
            node.classList.remove('related-highlight');
        });
        
        document.querySelectorAll('.connection-line').forEach(line => {
            line.classList.remove('related-highlight');
        });
        
        this.hideHighlightTooltip();
    }

    /**
     * 显示关联技能提示框
     */
    showHighlightTooltip(skill) {
        const tooltip = document.getElementById('highlightTooltip');
        const parentList = document.getElementById('parentSkillsList');
        const childList = document.getElementById('childSkillsList');
        
        if (!tooltip || !parentList || !childList) return;
        
        const skills = this.getCurrentSkills();
        
        // 构建父级技能列表
        let parentHtml = '';
        const parentIds = skill.parentIds || [];
        if (parentIds.length > 0) {
            parentHtml = '<h5>父级技能：</h5>';
            parentIds.forEach(parentId => {
                if (parentId) {
                    const parent = skills.find(s => s.id === parentId);
                    if (parent) {
                        parentHtml += `
                            <div class="related-skill-item">
                                <span class="skill-icon">${parent.icon || '🎯'}</span>
                                ${parent.name} (${this.getLevelInfo(parent.level).name})
                            </div>
                        `;
                    }
                }
            });
        } else {
            parentHtml = '<h5>父级技能：无</h5>';
        }
        
        // 构建子级技能列表
        let childHtml = '';
        const children = skills.filter(s => 
            s.parentIds && s.parentIds.includes(skill.id)
        );
        if (children.length > 0) {
            childHtml = '<h5>子级技能：</h5>';
            children.forEach(child => {
                childHtml += `
                    <div class="related-skill-item">
                        <span class="skill-icon">${child.icon || '🎯'}</span>
                        ${child.name} (${this.getLevelInfo(child.level).name})
                    </div>
                `;
            });
        } else {
            childHtml = '<h5>子级技能：无</h5>';
        }
        
        parentList.innerHTML = parentHtml;
        childList.innerHTML = childHtml;
        
        tooltip.style.display = 'block';
    }

    /**
     * 隐藏关联技能提示框
     */
    hideHighlightTooltip() {
        const tooltip = document.getElementById('highlightTooltip');
        if (tooltip) {
            tooltip.style.display = 'none';
        }
    }

    /**
     * 更新关联技能数量统计
     */
    updateRelatedSkillsCount() {
        const countElement = document.getElementById('relatedSkillsCount');
        if (countElement) {
            countElement.textContent = this.highlightedSkills.size;
        }
    }

    // ==================== 自定义图标选择框 ====================
    /**
     * 初始化4个父级选择框（严格限制最多4个）
     */
    initParentSelectors() {
        const parentContainer = document.getElementById('parentSkillsContainer');
        if (!parentContainer) {
            console.error('未找到父级技能容器：parentSkillsContainer');
            return;
        }
        
        // 清空容器，确保只创建4个选择框
        parentContainer.innerHTML = '';
        
        // 循环创建4个父级选择框
        for (let i = 0; i < this.maxParentCount; i++) {
            const formGroup = document.createElement('div');
            formGroup.className = 'form-group';
            formGroup.innerHTML = `
                <label for="parentSkill${i+1}">父级技能 ${i+1}（可选）：</label>
                <select id="parentSkill${i+1}" class="form-control parent-skill">
                    <option value="">无</option>
                </select>
            `;
            parentContainer.appendChild(formGroup);
            
            // 为每个选择框绑定去重事件
            const selector = formGroup.querySelector('.parent-skill');
            selector.addEventListener('change', () => {
                this.preventDuplicateParentSelection();
            });
        }
    }

    /**
     * 初始化自定义图标选择框（替代原生select）
     */
    initIconSelect() {
        const optionsContainer = document.getElementById('skillIconOptions');
        const trigger = document.getElementById('skillIconTrigger');
        const selectedIcon = document.getElementById('selectedIcon');
        const iconValue = document.getElementById('skillIconValue');
        
        if (!optionsContainer || !trigger || !selectedIcon || !iconValue) return;

        // 清空现有选项
        optionsContainer.innerHTML = '';

        // 生成图标选项
        this.skillIcons.forEach(icon => {
            const iconName = this.getIconName(icon);
            const option = document.createElement('div');
            option.className = 'custom-select-option';
            option.dataset.icon = icon;
            option.dataset.name = iconName;
            option.textContent = `${icon} ${iconName}`;

            // 默认选中第一个图标
            if (icon === '🎯') {
                option.classList.add('selected');
                selectedIcon.textContent = `${icon} ${iconName}`;
                iconValue.value = icon;
            }

            // 选项点击事件
            option.addEventListener('click', () => {
                // 移除其他选项的选中状态
                optionsContainer.querySelectorAll('.custom-select-option').forEach(opt => {
                    opt.classList.remove('selected');
                });
                // 设置当前选项为选中
                option.classList.add('selected');
                selectedIcon.textContent = `${icon} ${iconName}`;
                iconValue.value = icon;
                // 隐藏下拉列表
                optionsContainer.classList.remove('show');
                trigger.querySelector('.dropdown-arrow').style.transform = '';
            });

            optionsContainer.appendChild(option);
        });

        // 下拉框触发事件
        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            optionsContainer.classList.toggle('show');
            // 箭头旋转动画
            const arrow = trigger.querySelector('.dropdown-arrow');
            arrow.style.transform = optionsContainer.classList.contains('show') ? 'rotate(180deg)' : '';
        });

        // 点击页面其他区域关闭下拉框
        document.addEventListener('click', () => {
            optionsContainer.classList.remove('show');
            const arrow = trigger.querySelector('.dropdown-arrow');
            arrow.style.transform = '';
        });

        // 阻止下拉框内部点击事件冒泡
        optionsContainer.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    /**
     * 获取图标对应的中文名称
     */
    getIconName(icon) {
        const iconNames = {
            '🎯': '目标', '🌟': '天赋', '🔥': '热情', '⚡': '敏捷', '💡': '创意',
            '❤️': '爱心', '💪': '力量', '🎨': '艺术', '🎵': '音乐', '🎮': '游戏',
            '📝': '写作', '📚': '阅读', '🧮': '数学', '🧪': '实验', '🧑‍💻': '编程',
            '🧑‍🏫': '教学', '🧑‍🍳': '烹饪', '🧑‍🔧': '维修', '🧑‍🚒': '救援', '🧑‍⚕️': '医疗',
            '🧑‍✈️': '飞行', '🧑‍🚀': '航天', '🧑‍🌾': '农耕', '🧑‍🎨': '设计', '🧑‍🎤': '演唱',
            '🧑‍🎓': '学习', '🧑‍🏭': '制造', '🧑‍💼': '管理', '🧑‍🔬': '研究', '🧑‍🩹': '护理',
            '🧑‍🍼': '育儿', '🧹': '清洁', '🧺': '收纳', '🧻': '整理', '🛠️': '工具',
            '🛡️': '防护', '📸': '摄影', '📹': '摄像', '🎙️': '主持', '📊': '分析',
            '📈': '增长', '📉': '风控', '🔍': '洞察', '🔧': '调试', '🔨': '工匠',
            '⚙️': '机械', '🪛': '精细', '🧰': '工具箱', '🗺️': '导航'
        };
        return iconNames[icon] || '自定义';
    }

    // ==================== 事件监听初始化 ====================
    /**
     * 初始化事件监听
     */
    initializeEventListeners() {
        // ========== 画布管理事件 ==========
        const bindCanvasBtnEvent = (id, callback) => {
            const btn = document.getElementById(id);
            if (btn) btn.addEventListener('click', callback);
        };

        // 画布管理按钮
        bindCanvasBtnEvent('createCanvasBtn', () => this.createNewCanvas());
        bindCanvasBtnEvent('renameCanvasBtn', () => this.showRenameCanvasModal());
        bindCanvasBtnEvent('deleteCanvasBtn', () => this.deleteCurrentCanvas());
        bindCanvasBtnEvent('closeRenameModal', () => this.hideRenameCanvasModal());
        bindCanvasBtnEvent('cancelRenameBtn', () => this.hideRenameCanvasModal());

        // 画布选择下拉框切换
        const canvasSelector = document.getElementById('canvasSelector');
        if (canvasSelector) {
            canvasSelector.addEventListener('change', (e) => {
                this.switchCanvas(e.target.value);
            });
        }

        // 画布重命名表单提交
        const renameForm = document.getElementById('renameCanvasForm');
        if (renameForm) {
            renameForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const newName = document.getElementById('canvasNewName').value;
                this.renameCanvas(newName);
                this.hideRenameCanvasModal();
            });
        }

        // ========== 核心功能事件 ==========
        // 控制面板按钮事件
        const bindBtnEvent = (id, callback) => {
            const btn = document.getElementById(id);
            if (btn) btn.addEventListener('click', callback);
        };

        bindBtnEvent('addSkillBtn', () => {
            this.resetSkillForm();
            this.showSkillModal();
        });
        bindBtnEvent('exportBtn', () => this.exportCurrentCanvasData());
        bindBtnEvent('importBtn', () => document.getElementById('importFile').click());
        bindBtnEvent('resetViewBtn', () => this.resetView());
        bindBtnEvent('clearAllBtn', () => this.clearCurrentCanvas());
        bindBtnEvent('closeModal', () => this.hideSkillModal());
        bindBtnEvent('cancelBtn', () => this.hideSkillModal());
        bindBtnEvent('closeWelcomeModal', () => this.hideWelcomeModal());
        bindBtnEvent('startBtn', () => this.hideWelcomeModal());
        bindBtnEvent('helpBtn', () => this.showWelcomeModal());
        // 无限画布新增功能
        bindBtnEvent('showAllNodesBtn', () => this.showAllNodes());
        bindBtnEvent('centerSelectedNodeBtn', () => this.centerSelectedNode());

        // 表单提交事件
        const form = document.getElementById('addSkillForm');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveSkill();
            });
        }

        // 文件导入事件
        const importFile = document.getElementById('importFile');
        if (importFile) {
            importFile.addEventListener('change', (e) => this.importDataToCurrentCanvas(e));
        }

        // 画布事件 - 技能节点拖拽（空格按下时优先平移画布）
        if (this.canvas) {
            this.canvas.addEventListener('mousedown', (e) => {
                if (this.isSpacePressed || this.isPanning) return;
                const skillNode = e.target.closest('.skill-node');
                if (skillNode) {
                    this.startDraggingSkill(skillNode, e);
                }
            });
        }

        // 全局鼠标事件 - 技能节点拖拽逻辑
        document.addEventListener('mousemove', (e) => {
            if (this.isDraggingSkill) {
                this.dragSkill(e);
            }
        });

        document.addEventListener('mouseup', () => {
            if (this.isDraggingSkill) {
                this.stopDraggingSkill();
            }
        });

        // Ctrl键多选模式
        document.addEventListener('keydown', (e) => {
            this.isMultiSelectMode = e.ctrlKey || e.metaKey;
        });

        document.addEventListener('keyup', (e) => {
            if (e.key === 'Control' || e.key === 'Meta') {
                this.isMultiSelectMode = false;
            }
        });

        // 关闭/刷新标签页时：先保存最新数据，再弹出离开确认
        window.addEventListener('beforeunload', (e) => {
            this.saveCanvasData();
            e.preventDefault();
            // 现代浏览器会显示通用提示，自定义文案可能被忽略
            e.returnValue = '请确认已保留最新数据后再关闭页面';
            return e.returnValue;
        });

        // 部分移动端/后台场景补充保存
        window.addEventListener('pagehide', () => {
            this.saveCanvasData();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                this.saveCanvasData();
            }
        });

        // 模态框外部点击关闭
        const bindModalOutsideClose = (modalId) => {
            const modal = document.getElementById(modalId);
            if (modal) {
                modal.addEventListener('click', (e) => {
                    if (e.target === modal) {
                        this[`hide${modalId.charAt(0).toUpperCase() + modalId.slice(1)}Modal`]();
                    }
                });
            }
        };
        bindModalOutsideClose('skillModal');
        bindModalOutsideClose('welcomeModal');
        bindModalOutsideClose('renameCanvasModal');
    }

    // ==================== 无限画布核心功能 ====================
    /**
     * 重置画布视图（修复：滚动到左上角而非中心）
     */
    resetView() {
        this.setZoom(1);

        // 修复：重置画布滚动到左上角（确保能看到默认节点）
        const container = document.getElementById('canvasContainer');
        if (container) {
            // 平滑滚动到左上角
            container.scrollTo({
                left: 0,
                top: 0,
                behavior: 'smooth'
            });
        }
    }

    /**
     * 显示所有节点（自动滚动画布，让所有节点都在可视区域）
     */
    showAllNodes() {
        const container = document.getElementById('canvasContainer');
        const skills = this.getCurrentSkills();
        if (!container || skills.length === 0) return;

        // 计算所有节点的边界范围（逻辑坐标 → 滚动坐标需乘 scale）
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        const s = this.scaleFactor;

        skills.forEach(skill => {
            const size = this.getSkillNodeSize(skill.id);
            minX = Math.min(minX, skill.x);
            maxX = Math.max(maxX, skill.x + size.width);
            minY = Math.min(minY, skill.y);
            maxY = Math.max(maxY, skill.y + size.height);
        });

        // 计算画布需要滚动到的位置（让所有节点居中显示）
        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;
        const centerX = ((minX + maxX) / 2) * s - containerWidth / 2;
        const centerY = ((minY + maxY) / 2) * s - containerHeight / 2;

        // 平滑滚动到目标位置
        container.scrollTo({
            left: centerX,
            top: centerY,
            behavior: 'smooth'
        });
    }

    /**
     * 居中显示选中的节点
     */
    centerSelectedNode() {
        if (!this.selectedSkill && this.selectedSkills.size === 0) {
            alert('请先选中一个技能节点！');
            return;
        }

        const container = document.getElementById('canvasContainer');
        const skills = this.getCurrentSkills();
        const skillId = this.selectedSkill || Array.from(this.selectedSkills)[0];
        const skill = skills.find(s => s.id === skillId);
        if (!container || !skill) return;

        // 计算节点中心位置（逻辑坐标 → 滚动坐标）
        const size = this.getSkillNodeSize(skill.id);
        const s = this.scaleFactor;
        const nodeCenterX = (skill.x + size.width / 2) * s;
        const nodeCenterY = (skill.y + size.height / 2) * s;

        // 计算容器滚动位置（让节点居中）
        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;
        const scrollX = nodeCenterX - containerWidth / 2;
        const scrollY = nodeCenterY - containerHeight / 2;

        // 平滑滚动
        container.scrollTo({
            left: scrollX,
            top: scrollY,
            behavior: 'smooth'
        });
    }

    /**
     * 自动滚动画布（拖拽节点到边缘时触发）
     */
    autoScrollCanvas(e) {
        const container = document.getElementById('canvasContainer');
        if (!container) return;

        // 滚动触发区域（距离容器边缘30px时开始滚动）
        const scrollTrigger = 30;
        // 滚动速度
        const scrollSpeed = 8;

        const containerRect = container.getBoundingClientRect();
        const clientX = e.clientX;
        const clientY = e.clientY;

        // 横向滚动
        if (clientX < containerRect.left + scrollTrigger) {
            container.scrollLeft -= scrollSpeed;
        } else if (clientX > containerRect.right - scrollTrigger) {
            container.scrollLeft += scrollSpeed;
        }

        // 纵向滚动
        if (clientY < containerRect.top + scrollTrigger) {
            container.scrollTop -= scrollSpeed;
        } else if (clientY > containerRect.bottom - scrollTrigger) {
            container.scrollTop += scrollSpeed;
        }
    }

    /**
     * 滚动到指定技能节点位置（新增：修复节点不可见）
     */
    scrollToSkill(skillId) {
        const skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === skillId);
        if (!skill) return;

        const container = document.getElementById('canvasContainer');
        if (!container) return;

        // 滚动到技能节点位置（偏移 50px 避免贴边）
        container.scrollTo({
            left: skill.x * this.scaleFactor - 50,
            top: skill.y * this.scaleFactor - 50,
            behavior: 'smooth'
        });
    }

    // ==================== 技能节点拖拽 ====================
    /**
     * 开始拖动技能节点
     */
    startDraggingSkill(skillNode, e) {
        e.stopPropagation();
        this.isDraggingSkill = true;
        this.draggedSkillId = skillNode.getAttribute('data-skill-id');

        // 记录拖拽偏移量（逻辑画布坐标）
        const rect = skillNode.getBoundingClientRect();
        this.dragOffset = {
            x: (e.clientX - rect.left) / this.scaleFactor,
            y: (e.clientY - rect.top) / this.scaleFactor
        };

        // 多选时拖动其中一个，批量移动全部选中技能
        this.isBatchDragging = this.selectedSkills.has(this.draggedSkillId)
            && this.selectedSkills.size > 1;

        if (this.isBatchDragging) {
            const skills = this.getCurrentSkills();
            this.batchDragOrigins = {};
            this.selectedSkills.forEach(id => {
                const s = skills.find(item => item.id === id);
                if (s) {
                    this.batchDragOrigins[id] = { x: s.x, y: s.y };
                }
            });
            const anchor = this.batchDragOrigins[this.draggedSkillId];
            this.batchDragAnchor = anchor ? { x: anchor.x, y: anchor.y } : null;
        } else {
            this.batchDragOrigins = null;
            this.batchDragAnchor = null;
        }

        skillNode.style.zIndex = 100;
        document.body.style.cursor = 'grabbing';
        this.didDragSkill = false;
        this.dragStartPos = this.clientToCanvas(e.clientX, e.clientY);
    }

    /**
     * 拖动技能节点 - 无限画布：移除边界限制
     */
    dragSkill(e) {
        if (!this.isDraggingSkill || !this.draggedSkillId) return;

        let skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === this.draggedSkillId);
        const skillNode = document.querySelector(`[data-skill-id="${this.draggedSkillId}"]`);
        if (!skill || !skillNode || !this.canvas) return;

        const pos = this.clientToCanvas(e.clientX, e.clientY);
        if (this.dragStartPos) {
            const moved = Math.abs(pos.x - this.dragStartPos.x) + Math.abs(pos.y - this.dragStartPos.y);
            if (moved > 2) this.didDragSkill = true;
        }

        const x = pos.x - this.dragOffset.x;
        const y = pos.y - this.dragOffset.y;

        if (this.isBatchDragging && this.batchDragOrigins && this.batchDragAnchor) {
            const dx = x - this.batchDragAnchor.x;
            const dy = y - this.batchDragAnchor.y;

            this.selectedSkills.forEach(id => {
                const origin = this.batchDragOrigins[id];
                const s = skills.find(item => item.id === id);
                const node = this.canvas.querySelector(`[data-skill-id="${id}"]`);
                if (!origin || !s || !node) return;
                s.x = origin.x + dx;
                s.y = origin.y + dy;
                node.style.left = `${s.x}px`;
                node.style.top = `${s.y}px`;
            });
        } else {
            skill.x = x;
            skill.y = y;
            skillNode.style.left = `${x}px`;
            skillNode.style.top = `${y}px`;
        }

        // 实时更新连接线
        this.drawConnections();

        // 自动滚动画布
        this.autoScrollCanvas(e);
    }

    /**
     * 停止拖动技能节点
     */
    stopDraggingSkill() {
        if (this.draggedSkillId) {
            const skillNode = document.querySelector(`[data-skill-id="${this.draggedSkillId}"]`);
            if (skillNode) skillNode.style.zIndex = '';

            // 保存位置
            let skills = this.getCurrentSkills();
            this.setCurrentSkills(skills);
        }

        this.isDraggingSkill = false;
        this.draggedSkillId = null;
        this.isBatchDragging = false;
        this.batchDragOrigins = null;
        this.batchDragAnchor = null;
        this.dragStartPos = null;
        document.body.style.cursor = '';
    }

    // ==================== 技能数据管理 ====================
    /**
     * 清空当前画布的所有技能
     */
    clearCurrentCanvas() {
        const canvasName = this.canvasData[this.currentCanvasId].name;
        if (!confirm(`⚠️ 确定要清空画布「${canvasName}」的所有技能吗？`)) return;
        
        this.setCurrentSkills([]);
        this.selectedSkill = null;
        this.selectedSkills.clear();
        this.clearSkillInfo();
        this.renderSkillTree();
        this.updateStatistics();
        
        this.showUnlockNotification({ name: canvasName, level: 0 }, `画布「${canvasName}」已清空`);
    }

    /**
     * 导出当前画布数据
     */
    exportCurrentCanvasData() {
        if (!this.canvasData[this.currentCanvasId]) return;
        
        const canvas = this.canvasData[this.currentCanvasId];
        const dataStr = JSON.stringify(canvas, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
        const exportFileName = `${canvas.name}_${new Date().toISOString().slice(0,10)}.json`;

        const link = document.createElement('a');
        link.href = dataUri;
        link.download = exportFileName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    /**
     * 导入数据到当前画布
     */
    importDataToCurrentCanvas(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const importedData = JSON.parse(e.target.result);
                // 兼容两种格式：完整画布数据 或 仅技能数组
                let importedSkills = [];
                
                if (Array.isArray(importedData)) {
                    importedSkills = importedData;
                } else if (importedData.skills && Array.isArray(importedData.skills)) {
                    importedSkills = importedData.skills;
                } else {
                    alert('❌ 导入的数据格式不正确！');
                    return;
                }

                // 处理导入数据，确保父级最多4个
                const processedSkills = importedSkills.map(skill => {
                    let parentIds = [];
                    if (skill.parentId && !skill.parentIds) {
                        parentIds = [skill.parentId];
                    } else if (skill.parentIds) {
                        parentIds = Array.isArray(skill.parentIds) ? skill.parentIds : [skill.parentIds];
                    }

                    return {
                        ...skill,
                        parentIds: parentIds.slice(0, this.maxParentCount), // 最多4个父级
                        level: skill.level || 0,
                        icon: skill.icon || '🎯',
                        x: skill.x || 200, // 修复：导入技能默认x坐标200
                        y: skill.y || 200, // 修复：导入技能默认y坐标200
                        completed: skill.completed || (skill.level >= 5)
                    };
                });

                // 合并或替换（这里选择替换）
                if (confirm(`✅ 成功解析${processedSkills.length}个技能，是否替换当前画布的所有技能？`)) {
                    this.setCurrentSkills(processedSkills);
                    this.selectedSkill = null;
                    this.selectedSkills.clear();
                    this.clearSkillInfo();
                    this.renderSkillTree();
                    this.updateStatistics();
                    
                    // 修复：导入后滚动到左上角
                    const canvasContainer = document.getElementById('canvasContainer');
                    if (canvasContainer) {
                        canvasContainer.scrollLeft = 0;
                        canvasContainer.scrollTop = 0;
                    }
                    
                    this.showUnlockNotification(
                        { name: this.canvasData[this.currentCanvasId].name, level: 0 }, 
                        `成功导入${processedSkills.length}个技能到当前画布`
                    );
                }
            } catch (e) {
                console.error('导入数据失败：', e);
                alert('❌ 导入数据失败，请检查文件格式！');
            } finally {
                // 清空文件输入
                document.getElementById('importFile').value = '';
            }
        };
        reader.readAsText(file);
    }

    /**
     * 防止父级技能重复选择（适配最多4个）
     */
    preventDuplicateParentSelection() {
        const selectors = document.querySelectorAll('.parent-skill');
        if (!selectors.length) return;

        // 收集已选值（去重）
        const selectedValues = [];
        Array.from(selectors).forEach(selector => {
            const value = selector.value;
            if (value && !selectedValues.includes(value)) {
                selectedValues.push(value);
            }
        });

        // 检查重复并提示
        const allValues = Array.from(selectors).map(s => s.value).filter(v => v);
        if (allValues.length !== selectedValues.length) {
            alert('⚠️ 不能选择重复的父级技能！');
            
            // 重置重复项（保留第一个，清空后续）
            const valueMap = {};
            Array.from(selectors).forEach(selector => {
                const value = selector.value;
                if (value) {
                    if (valueMap[value]) {
                        selector.value = ''; // 清空重复选择
                    } else {
                        valueMap[value] = true;
                    }
                }
            });
        }
    }

    // ==================== 技能表单处理 ====================
    /**
     * 绑定等级滑块事件
     */
    bindLevelSliderEvent() {
        const slider = document.getElementById('completionRateInput');
        const levelText = document.getElementById('levelText');
        if (!slider || !levelText) return;

        slider.addEventListener('input', () => {
            const level = parseInt(slider.value);
            const levelInfo = this.getLevelInfo(level);
            levelText.textContent = `${level}星 (${levelInfo.name})`;
        });
    }

    /**
     * 应用画布 CSS 缩放（真正的相机缩放，而非改字体尺寸）
     */
    applyCanvasZoom() {
        const scaler = document.getElementById('canvasScaler');
        const canvas = this.canvas || document.getElementById('skillCanvas');
        const size = this.canvasSize;
        const s = this.scaleFactor;

        if (scaler) {
            scaler.style.width = `${size * s}px`;
            scaler.style.height = `${size * s}px`;
        }
        if (canvas) {
            canvas.style.transform = `scale(${s})`;
        }
    }

    /**
     * 设置画布缩放比例（可按鼠标锚点缩放）
     */
    setZoom(scale, anchorEvent = null) {
        const container = document.getElementById('canvasContainer');
        const zoomSlider = document.getElementById('zoomSlider');
        const zoomValue = document.getElementById('zoomValue');
        const oldScale = this.scaleFactor;
        const newScale = Math.max(this.minZoom, Math.min(this.maxZoom, parseFloat(Number(scale).toFixed(1))));

        if (!container || newScale === oldScale) {
            if (zoomSlider) zoomSlider.value = this.scaleFactor;
            if (zoomValue) zoomValue.textContent = `${Math.round(this.scaleFactor * 100)}%`;
            return;
        }

        const rect = container.getBoundingClientRect();
        const anchorX = anchorEvent
            ? anchorEvent.clientX - rect.left
            : container.clientWidth / 2;
        const anchorY = anchorEvent
            ? anchorEvent.clientY - rect.top
            : container.clientHeight / 2;

        // 缩放前，锚点对应的逻辑画布坐标
        const logicX = (container.scrollLeft + anchorX) / oldScale;
        const logicY = (container.scrollTop + anchorY) / oldScale;

        this.scaleFactor = newScale;
        this.applyCanvasZoom();

        // 缩放后保持锚点内容不动
        container.scrollLeft = logicX * newScale - anchorX;
        container.scrollTop = logicY * newScale - anchorY;

        if (zoomSlider) zoomSlider.value = this.scaleFactor;
        if (zoomValue) zoomValue.textContent = `${Math.round(this.scaleFactor * 100)}%`;
    }

    /**
     * 屏幕坐标转画布逻辑坐标
     */
    clientToCanvas(clientX, clientY) {
        const canvasRect = this.canvas.getBoundingClientRect();
        return {
            x: (clientX - canvasRect.left) / this.scaleFactor,
            y: (clientY - canvasRect.top) / this.scaleFactor
        };
    }

    /**
     * 绑定缩放控制事件
     */
    bindCanvasZoomEvents() {
        const zoomSlider = document.getElementById('zoomSlider');
        const zoomInBtn = document.getElementById('zoomInBtn');
        const zoomOutBtn = document.getElementById('zoomOutBtn');
        const zoomValue = document.getElementById('zoomValue');
        const canvasContainer = document.getElementById('canvasContainer');
        if (!zoomSlider || !zoomValue) return;

        // 初始化显示
        zoomSlider.value = this.scaleFactor;
        zoomValue.textContent = `${Math.round(this.scaleFactor * 100)}%`;

        // 滑块缩放
        zoomSlider.addEventListener('input', () => {
            this.setZoom(parseFloat(zoomSlider.value));
        });

        // 按钮缩放
        if (zoomInBtn) {
            zoomInBtn.addEventListener('click', () => {
                this.setZoom(this.scaleFactor + 0.1);
            });
        }

        if (zoomOutBtn) {
            zoomOutBtn.addEventListener('click', () => {
                this.setZoom(this.scaleFactor - 0.1);
            });
        }

        // Ctrl + 滚轮缩放画布（passive: false 才能拦截浏览器默认页面缩放）
        if (canvasContainer) {
            canvasContainer.addEventListener('wheel', (e) => {
                if (!(e.ctrlKey || e.metaKey)) return;
                e.preventDefault();
                e.stopPropagation();

                const delta = e.deltaY > 0 ? -0.1 : 0.1;
                this.setZoom(this.scaleFactor + delta, e);
            }, { passive: false });
        }
    }

    /**
     * 获取等级信息
     */
    getLevelInfo(stars) {
        stars = Math.max(0, Math.min(5, parseInt(stars) || 0));
        return this.levelConfig.find(level => level.stars === stars) || this.levelConfig[0];
    }

    /**
     * 重置技能表单（清空4个父级选择框）
     */
    resetSkillForm() {
        // 清空基础字段
        const clearField = (id) => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        };
        clearField('skillId');
        clearField('skillName');
        clearField('skillDescription');

        // 清空4个父级选择框
        document.querySelectorAll('.parent-skill').forEach(selector => {
            selector.value = '';
        });

        // 重置图标选择框
        const selectedIcon = document.getElementById('selectedIcon');
        const iconValue = document.getElementById('skillIconValue');
        const optionsContainer = document.getElementById('skillIconOptions');
        if (selectedIcon && iconValue && optionsContainer) {
            selectedIcon.textContent = '🎯 目标';
            iconValue.value = '🎯';
            optionsContainer.querySelectorAll('.custom-select-option').forEach(opt => {
                opt.classList.remove('selected');
                if (opt.dataset.icon === '🎯') {
                    opt.classList.add('selected');
                }
            });
        }
        
        // 重置等级滑块
        const slider = document.getElementById('completionRateInput');
        const levelText = document.getElementById('levelText');
        if (slider && levelText) {
            slider.value = 0;
            levelText.textContent = '0星 (未入门)';
        }

        // 更新模态框标题
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) modalTitle.textContent = '添加新技能';

        // 更新父级选项
        this.updateParentSelect();
    }

    /**
     * 显示技能模态框
     */
    showSkillModal() {
        const modal = document.getElementById('skillModal');
        if (modal) {
            modal.style.display = 'block';
            this.updateParentSelect();
        }
    }

    /**
     * 隐藏技能模态框
     */
    hideSkillModal() {
        const modal = document.getElementById('skillModal');
        if (modal) modal.style.display = 'none';
        this.resetSkillForm();
    }

    /**
     * 显示操作说明模态框
     */
    showWelcomeModal() {
        const modal = document.getElementById('welcomeModal');
        if (modal) modal.style.display = 'flex';
    }

    /**
     * 隐藏操作说明模态框
     */
    hideWelcomeModal() {
        const modal = document.getElementById('welcomeModal');
        if (modal) modal.style.display = 'none';
    }

    /**
     * 显示画布重命名模态框
     */
    showRenameCanvasModal() {
        const modal = document.getElementById('renameCanvasModal');
        const nameInput = document.getElementById('canvasNewName');
        
        if (modal && nameInput && this.canvasData[this.currentCanvasId]) {
            // 填充当前画布名称
            nameInput.value = this.canvasData[this.currentCanvasId].name;
            modal.style.display = 'block';
            // 聚焦输入框
            nameInput.focus();
            nameInput.select();
        }
    }

    /**
     * 隐藏画布重命名模态框
     */
    hideRenameCanvasModal() {
        const modal = document.getElementById('renameCanvasModal');
        if (modal) {
            modal.style.display = 'none';
            // 清空输入框
            const nameInput = document.getElementById('canvasNewName');
            if (nameInput) nameInput.value = '';
        }
    }

    /**
     * 更新父级技能选择框选项（最多4个）
     */
    updateParentSelect() {
        const selectors = document.querySelectorAll('.parent-skill');
        if (!selectors.length) return;

        // 获取当前编辑的技能ID（排除自身作为父级）
        const currentSkillId = document.getElementById('skillId')?.value || '';
        // 获取当前画布的技能
        const skills = this.getCurrentSkills();

        // 构建技能选项
        const rootSkills = skills.filter(skill => {
            const isRoot = !skill.parentIds || skill.parentIds.length === 0 || skill.parentIds.every(p => !p);
            return isRoot && skill.id !== currentSkillId;
        });

        const childSkills = skills.filter(skill => {
            const isChild = skill.parentIds && skill.parentIds.length > 0 && skill.parentIds.some(p => p);
            return isChild && skill.id !== currentSkillId;
        });

        // 生成选项HTML
        let optionsHtml = '';
        if (rootSkills.length > 0) {
            optionsHtml += '<optgroup label="根技能">';
            rootSkills.forEach(skill => {
                const levelInfo = this.getLevelInfo(skill.level);
                optionsHtml += `<option value="${skill.id}">${skill.name} (${levelInfo.name})</option>`;
            });
            optionsHtml += '</optgroup>';
        }

        if (childSkills.length > 0) {
            optionsHtml += '<optgroup label="子技能">';
            childSkills.forEach(skill => {
                const levelInfo = this.getLevelInfo(skill.level);
                optionsHtml += `<option value="${skill.id}">${skill.name} (${levelInfo.name})</option>`;
            });
            optionsHtml += '</optgroup>';
        }

        // 更新所有4个选择框
        selectors.forEach(selector => {
            selector.innerHTML = '<option value="">无</option>' + optionsHtml;
        });
    }

    // ==================== 技能核心操作 ====================
    /**
     * 保存技能（严格限制最多4个父级，修复节点默认坐标）
     */
    saveSkill() {
        // 获取当前画布的技能
        let skills = this.getCurrentSkills();
        
        // 获取表单数据
        const skillId = document.getElementById('skillId')?.value || '';
        const name = document.getElementById('skillName')?.value.trim() || '';
        const description = document.getElementById('skillDescription')?.value.trim() || '';
        // 从自定义图标选择框获取值
        const icon = document.getElementById('skillIconValue')?.value || '🎯';
        const level = parseInt(document.getElementById('completionRateInput')?.value || 0);

        // 验证技能名称
        if (!name) {
            alert('❌ 技能名称不能为空！');
            return;
        }

        // 获取最多4个父级ID（过滤空值）
        const parentIds = Array.from(document.querySelectorAll('.parent-skill'))
            .map(s => s.value)
            .filter(v => v)
            .slice(0, this.maxParentCount); // 强制最多4个

        // 编辑现有技能
        if (skillId) {
            const index = skills.findIndex(s => s.id === skillId);
            if (index !== -1) {
                skills[index] = {
                    ...skills[index],
                    name,
                    description,
                    parentIds, // 最多4个父级
                    icon,
                    level: Math.max(0, Math.min(5, level)),
                    completed: level >= 5
                };
            }
        } 
        // 添加新技能（修复：默认坐标改为左上角200px）
        else {
            // 默认位置：画布左上角附近（逻辑坐标，与缩放无关）
            const canvasContainer = document.getElementById('canvasContainer');
            let x = 200;
            let y = 200;

            // 初始化画布容器滚动到左上角（确保能看到默认节点）
            if (canvasContainer) {
                canvasContainer.scrollLeft = 0;
                canvasContainer.scrollTop = 0;
            }

            const skill = {
                id: Date.now().toString(),
                name,
                description,
                parentIds, // 最多4个父级
                icon,
                level: 0,
                completed: false,
                x: x,
                y: y
            };
            skills.push(skill);
        }

        // 保存并刷新界面
        this.setCurrentSkills(skills);
        this.renderSkillTree();
        this.updateStatistics();
        this.resetView();
        this.hideSkillModal();

        // 修复：新增技能后自动滚动到该节点
        if (!skillId) {
            // 新增技能，滚动到该节点
            const newSkillId = skills[skills.length - 1].id;
            setTimeout(() => this.scrollToSkill(newSkillId), 100);
        }

        // 提示信息
        this.showUnlockNotification(
            { name, level }, 
            `${skillId ? '编辑' : '添加'}技能「${name}」成功！`
        );
    }

    /**
     * 编辑技能（精准回显最多4个父级）
     */
    editSkill(skillId) {
        const skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === skillId);
        if (!skill) return;

        // 填充基础信息
        const setFieldValue = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.value = value;
        };
        setFieldValue('skillId', skill.id);
        setFieldValue('skillName', skill.name);
        setFieldValue('skillDescription', skill.description);
        setFieldValue('completionRateInput', skill.level || 0);

        // 更新等级显示
        const levelText = document.getElementById('levelText');
        if (levelText) {
            const levelInfo = this.getLevelInfo(skill.level || 0);
            levelText.textContent = `${skill.level || 0}星 (${levelInfo.name})`;
        }

        // 更新模态框标题
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) modalTitle.textContent = '编辑技能';

        // 回显自定义图标选择框的值
        const selectedIcon = document.getElementById('selectedIcon');
        const iconValue = document.getElementById('skillIconValue');
        const optionsContainer = document.getElementById('skillIconOptions');
        if (selectedIcon && iconValue && optionsContainer) {
            const icon = skill.icon || '🎯';
            const iconName = this.getIconName(icon);
            selectedIcon.textContent = `${icon} ${iconName}`;
            iconValue.value = icon;
            
            // 更新选项的选中状态
            optionsContainer.querySelectorAll('.custom-select-option').forEach(opt => {
                opt.classList.remove('selected');
                if (opt.dataset.icon === icon) {
                    opt.classList.add('selected');
                }
            });
        }

        // 先更新父级选项，再回显原有父级（最多4个）
        this.updateParentSelect();
        
        // 延迟回显确保选项加载完成
        setTimeout(() => {
            const parentIds = skill.parentIds || [];
            const selectors = document.querySelectorAll('.parent-skill');
            
            // 按顺序回显最多4个父级
            selectors.forEach((selector, index) => {
                const targetValue = parentIds[index] || '';
                // 检查选项是否存在
                const optionExists = Array.from(selector.options).some(opt => opt.value === targetValue);
                selector.value = optionExists ? targetValue : '';
            });
        }, 50);

        // 显示模态框
        this.showSkillModal();
    }

    /**
     * 删除技能（递归删除子技能）
     */
    deleteSkill(skillId) {
        if (!confirm('⚠️ 确定要删除这个技能吗？这将同时删除所有子技能！')) return;

        let skills = this.getCurrentSkills();
        skills = this.deleteSkillRecursiveHelper(skills, skillId);
        
        // 保存并刷新
        this.setCurrentSkills(skills);
        this.renderSkillTree();
        this.updateStatistics();
        this.clearSkillInfo();

        // 从选中集合中移除
        this.selectedSkills.delete(skillId);
        if (this.selectedSkill === skillId) {
            this.selectedSkill = null;
        }

        // 提示信息
        this.showUnlockNotification(
            { name: '删除技能', level: 0 }, 
            '技能及关联子技能已成功删除！'
        );
    }

    /**
     * 递归删除技能及子技能（辅助方法）
     */
    deleteSkillRecursiveHelper(skills, skillId) {
        // 查找并删除所有子技能
        const childSkills = skills.filter(skill => {
            return skill.parentIds && skill.parentIds.includes(skillId);
        });
        childSkills.forEach(child => {
            skills = this.deleteSkillRecursiveHelper(skills, child.id);
        });

        // 删除当前技能
        skills = skills.filter(skill => skill.id !== skillId);

        // 清除选中状态
        if (this.selectedSkill === skillId) {
            this.selectedSkill = null;
        }

        return skills;
    }

    /**
     * 升级技能等级
     */
    upgradeSkill(skillId) {
        let skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === skillId);
        if (!skill) return;

        // 检查父级是否全部满足条件
        if (this.isSkillLocked(skill)) {
            alert('❌ 该技能的父级未全部达到2星，无法点亮/升级！');
            return;
        }

        // 检查是否已达满级
        const currentLevel = skill.level || 0;
        if (currentLevel >= 5) {
            alert('✅ 该技能已达到最高等级（大师）！');
            return;
        }

        // 升级等级
        skill.level = currentLevel + 1;
        skill.completed = skill.level >= 5;

        // 添加升级动画
        const nodeElement = document.querySelector(`[data-skill-id="${skillId}"]`);
        if (nodeElement) {
            nodeElement.classList.add('unlocking');
            setTimeout(() => nodeElement.classList.remove('unlocking'), 600);
        }

        // 显示升级通知
        const levelInfo = this.getLevelInfo(skill.level);
        this.showUnlockNotification(skill, `升级到${levelInfo.name}！`);

        // 保存并刷新
        this.setCurrentSkills(skills);
        this.renderSkillTree();
        this.updateStatistics();
        this.updateSkillInfo(skill);
    }

    /**
     * 检查技能是否被锁定（父级未全部达标）
     */
    isSkillLocked(skill) {
        // 根技能不锁定
        if (!skill.parentIds || skill.parentIds.length === 0) return false;

        const validParentIds = skill.parentIds.filter(id => id);
        if (validParentIds.length === 0) return false;

        const skills = this.getCurrentSkills();
        // 任意父级未达到2星则锁定
        return validParentIds.some(parentId => {
            const parentSkill = skills.find(s => s.id === parentId);
            return !parentSkill || parentSkill.level < 2;
        });
    }

    /**
     * 显示解锁/升级通知
     */
    showUnlockNotification(skill, message = '') {
        const levelInfo = this.getLevelInfo(skill.level || 0);
        const notification = document.createElement('div');
        notification.className = 'unlock-notification';
        notification.innerHTML = `
            <div class="notification-content">
                <h4>🎉 ${message || `技能${levelInfo.name}解锁！`}</h4>
                <p>${skill.name} (${skill.level || 0}星)</p>
            </div>
        `;

        document.body.appendChild(notification);

        // 显示通知
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 100);

        // 3秒后隐藏并移除
        setTimeout(() => {
            notification.style.transform = 'translateX(120%)';
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 300);
        }, 3000);
    }

    // ==================== 渲染与统计 ====================
    /**
     * 渲染技能树（核心方法）
     */
    renderSkillTree() {
        if (!this.canvas) return;

        // 清空画布
        this.canvas.innerHTML = '';

        // 获取当前画布的技能
        const skills = this.getCurrentSkills();

        // 先绘制节点（高度随文字自适应），再按实际尺寸画连线
        skills.forEach(skill => {
            this.createSkillElement(skill);
        });
        this.drawConnections();

        // 更新关联技能高亮
        if (this.highlightMode && this.highlightedSkills.size > 0) {
            this.updateHighlight();
        }
    }

    /**
     * 获取节点实际尺寸（自适应高度后用于连线/居中）
     */
    getSkillNodeSize(skillId) {
        const node = this.canvas?.querySelector(`[data-skill-id="${skillId}"]`);
        if (node) {
            return {
                width: node.offsetWidth || this.baseSizes.nodeWidth,
                height: node.offsetHeight || this.baseSizes.nodeHeight
            };
        }
        return {
            width: this.baseSizes.nodeWidth,
            height: this.baseSizes.nodeHeight
        };
    }

    /**
     * 创建单个技能节点元素
     */
    createSkillElement(skill) {
        if (!this.canvas) return;

        const isLocked = this.isSkillLocked(skill);
        const isSelected = this.selectedSkill === skill.id || this.selectedSkills.has(skill.id);
        const isHighlighted = this.highlightedSkills.has(skill.id);
        
        // 固定宽度，高度随内容增高（完整显示技能名与锁定提示）
        const nodeWidth = this.baseSizes.nodeWidth;
        const iconSize = this.baseSizes.iconSize;
        const fontSize = this.baseSizes.fontSize;
        const starSize = this.baseSizes.starSize;

        // 创建节点元素
        const node = document.createElement('div');
        node.className = `skill-node ${skill.completed ? 'completed' : ''} ${isLocked ? 'locked' : ''} ${isSelected ? 'selected' : ''} ${isHighlighted ? 'related-highlight' : ''}`;
        node.dataset.skillId = skill.id;

        // 设置节点位置和尺寸
        node.style.left = `${skill.x}px`;
        node.style.top = `${skill.y}px`;
        node.style.width = `${nodeWidth}px`;
        node.style.minHeight = `${this.baseSizes.nodeHeight}px`;
        node.style.height = 'auto';
        node.style.borderRadius = `16px`;
        node.style.padding = `12px`;
        node.style.display = 'flex';
        node.style.flexDirection = 'column';
        node.style.alignItems = 'center';
        node.style.justifyContent = 'center';
        node.style.textAlign = 'center';
        node.style.cursor = isLocked ? 'not-allowed' : 'pointer';

        // 设置背景样式
        if (isLocked) {
            node.style.background = 'linear-gradient(135deg, #F5F5F5 0%, #E8E8E8 100%)';
            node.style.border = `2px solid #E0E0E0`;
        } else if (skill.completed) {
            node.style.background = 'linear-gradient(135deg, #4A90E2 0%, #5C6BC0 100%)';
            node.style.border = `2px solid #357ABD`;
            node.style.color = '#FFFFFF';
        } else {
            node.style.background = 'linear-gradient(135deg, #D9E8FF 0%, #E8F0FF 100%)';
            node.style.border = `2px solid #4A90E2`;
        }

        // 生成星级HTML（极致紧凑）
        const starGap = 1;
        const level = skill.level || 0;
        let starsHtml = '';
        for (let i = 1; i <= 5; i++) {
            starsHtml += `<span class="star ${i <= level ? 'filled' : ''}" style="font-size: ${starSize}px; margin: 0 ${starGap/2}px;">★</span>`;
        }

        // 锁定提示
        const lockTip = isLocked ? `<small class="skill-lock-tip" style="font-size: ${fontSize * 0.7}px; color: #FF6B6B; margin-top: 4px; display: block; line-height: 1.2;">（无法点亮）</small>` : '';

        // 节点内容
        node.innerHTML = `
            <div class="skill-icon-wrapper" style="font-size: ${iconSize}px; width: ${iconSize}px; height: ${iconSize}px; flex-shrink: 0;">
                <span class="skill-icon">${skill.icon || '🎯'}</span>
            </div>
            <div class="skill-name" style="font-size: ${fontSize}px; margin-bottom: 6px; font-weight: 500; line-height: 1.25;">${skill.name}</div>
            <div class="skill-stars" style="margin: 6px 0; display: flex; justify-content: center; align-items: center; padding: 0 4px; flex-shrink: 0;">${starsHtml}</div>
            <div class="skill-level" style="font-size: ${fontSize * 0.85}px; margin-top: 2px; opacity: 0.9; flex-shrink: 0; line-height: 1.2;">${this.getLevelInfo(level).name}</div>
            ${lockTip}
        `;

        // 设置图标容器样式
        const iconWrapper = node.querySelector('.skill-icon-wrapper');
        if (iconWrapper) {
            iconWrapper.style.borderRadius = '50%';
            iconWrapper.style.display = 'flex';
            iconWrapper.style.alignItems = 'center';
            iconWrapper.style.justifyContent = 'center';
            iconWrapper.style.marginBottom = `6px`;
            
            if (isLocked) {
                iconWrapper.style.background = '#EEEEEE';
                node.querySelector('.skill-icon').style.color = '#BDBDBD';
            } else if (skill.completed) {
                iconWrapper.style.background = 'rgba(255,255,255,0.2)';
                node.querySelector('.skill-icon').style.color = '#FFFFFF';
            } else {
                iconWrapper.style.background = 'rgba(74, 144, 226, 0.1)';
                node.querySelector('.skill-icon').style.color = '#4A90E2';
            }
        }

        // 绑定事件
        node.addEventListener('click', (e) => {
            e.stopPropagation();
            // 拖拽结束后会冒泡出 click，避免清掉多选
            if (this.didDragSkill) {
                this.didDragSkill = false;
                return;
            }
            if (this.isMultiSelectMode) {
                this.toggleSkillSelection(skill.id, true);
            } else {
                this.selectSkill(skill.id);
            }
        });

        node.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            if (!isLocked) {
                this.upgradeSkill(skill.id);
            } else {
                alert('❌ 该技能的父级未全部达到2星，无法点亮/升级！');
            }
        });

        // 鼠标悬停事件 - 关联高亮
        node.addEventListener('mouseenter', (e) => {
            e.stopPropagation();
            this.hoveredSkill = skill.id;
            if (this.highlightMode && !this.isSelecting) {
                this.highlightRelatedSkills(skill.id);
            }
        });

        node.addEventListener('mouseleave', (e) => {
            e.stopPropagation();
            this.hoveredSkill = null;
            if (this.highlightMode && !this.selectedSkill) {
                this.clearHighlight();
            }
        });

        // 添加到画布
        this.canvas.appendChild(node);
        return node;
    }

    /**
     * 绘制技能连接线（适配最多4个父级）
     */
    drawConnections() {
        if (!this.canvas) return;

        // 清除现有连接线
        this.canvas.querySelectorAll('.connection-line').forEach(line => line.remove());

        // 获取当前画布的技能
        const skills = this.getCurrentSkills();

        // 为每个技能绘制到父级的连接线
        skills.forEach(skill => {
            const parentIds = skill.parentIds || [];
            const validParentIds = parentIds.filter(id => id);

            // 最多绘制4个父级的连接线
            validParentIds.forEach(parentId => {
                const parent = skills.find(s => s.id === parentId);
                if (!parent) return;

                // 创建连接线元素
                const line = document.createElement('div');
                line.className = 'connection-line';

                // 线宽使用基准尺寸（随画布 CSS 缩放）
                const lineWidth = this.baseSizes.lineWidth;

                // 检查父级是否达标
                const parentLevelValid = parent.level >= 2;
                const allParentsValid = validParentIds.every(pid => {
                    const p = skills.find(s => s.id === pid);
                    return p && p.level >= 2;
                });

                // 检查是否为高亮关联的连接线
                const isHighlighted = this.highlightedSkills.has(parentId) && this.highlightedSkills.has(skill.id);

                // 设置连接线样式
                if (isHighlighted) {
                    line.classList.add('related-highlight');
                    line.style.background = 'linear-gradient(90deg, #9C27B0 0%, #BA68C8 100%)';
                    line.style.boxShadow = `0 2px 8px rgba(156, 39, 176, 0.2)`;
                    line.style.height = `${lineWidth * 1.4}px`;
                } else if (allParentsValid) {
                    line.classList.add('active');
                    line.style.background = 'linear-gradient(90deg, #4A90E2 0%, #5C6BC0 100%)';
                    line.style.boxShadow = `0 2px 8px rgba(74, 144, 226, 0.2)`;
                    line.style.height = `${lineWidth * 1.2}px`;
                } else if (parentLevelValid) {
                    line.style.background = 'linear-gradient(90deg, #88C0E8 0%, #90CAF9 100%)';
                    line.style.opacity = '0.8';
                    line.style.height = `${lineWidth}px`;
                } else {
                    line.style.background = 'linear-gradient(90deg, #BDBDBD 0%, #E0E0E0 100%)';
                    line.style.opacity = '0.6';
                    line.style.borderStyle = 'dashed';
                    line.style.height = `${lineWidth}px`;
                }

                // 按节点实际尺寸计算中心（高度随文字变化）
                const parentSize = this.getSkillNodeSize(parent.id);
                const childSize = this.getSkillNodeSize(skill.id);

                const parentX = parent.x + parentSize.width / 2;
                const parentY = parent.y + parentSize.height / 2;
                const childX = skill.x + childSize.width / 2;
                const childY = skill.y + childSize.height / 2;

                // 计算线的长度和角度
                const dx = childX - parentX;
                const dy = childY - parentY;
                const length = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx) * 180 / Math.PI;

                // 设置连接线位置和变换
                line.style.width = `${length}px`;
                line.style.left = `${parentX}px`;
                line.style.top = `${parentY}px`;
                line.style.transform = `rotate(${angle}deg)`;
                line.style.transformOrigin = '0 50%';

                // 添加到画布
                this.canvas.appendChild(line);
            });
        });
    }

    /**
     * 选择技能（显示详情）
     */
    selectSkill(skillId) {
        const skills = this.getCurrentSkills();
        const skill = skills.find(s => s.id === skillId);
        if (!skill) return;

        this.selectedSkill = skillId;
        this.selectedSkills.clear();
        this.selectedSkills.add(skillId);
        this.updateSkillInfo(skill);

        // 更新节点选中状态
        this.canvas.querySelectorAll('.skill-node').forEach(node => {
            node.classList.remove('selected');
            if (node.dataset.skillId === skillId) {
                node.classList.add('selected');
            }
        });

        // 高亮关联技能
        if (this.highlightMode) {
            this.highlightRelatedSkills(skillId);
        }
    }

    /**
     * 更新技能信息面板
     */
    updateSkillInfo(skill) {
        const infoPanel = document.getElementById('skillInfo');
        if (!infoPanel || !skill) return;

        const isLocked = this.isSkillLocked(skill);
        const levelInfo = this.getLevelInfo(skill.level);
        
        // 构建父级信息
        let parentInfo = '无';
        if (skill.parentIds && skill.parentIds.length > 0) {
            const validParents = skill.parentIds.filter(id => id);
            if (validParents.length > 0) {
                const skills = this.getCurrentSkills();
                parentInfo = validParents.map(pid => {
                    const parent = skills.find(s => s.id === pid);
                    return parent ? `${parent.name} (${this.getLevelInfo(parent.level).name})` : '未知';
                }).join('<br>');
            }
        }

        // 构建子级信息
        let childInfo = '无';
        const children = this.getCurrentSkills().filter(s => 
            s.parentIds && s.parentIds.includes(skill.id)
        );
        if (children.length > 0) {
            childInfo = children.map(child => 
                `${child.name} (${this.getLevelInfo(child.level).name})`
            ).join('<br>');
        }

        // 构建操作按钮
        const actionsHtml = `
            <div class="skill-actions">
                <button onclick="skillTree.editSkill('${skill.id}')" class="btn btn-primary">编辑</button>
                <button onclick="skillTree.upgradeSkill('${skill.id}')" class="btn btn-success" ${isLocked ? 'disabled' : ''}>
                    ${skill.level >= 5 ? '已满级' : '升级'}
                </button>
                <button onclick="skillTree.deleteSkill('${skill.id}')" class="btn btn-danger">删除</button>
                <button onclick="skillTree.highlightRelatedSkills('${skill.id}')" class="btn btn-secondary">查看关联</button>
            </div>
        `;

        // 更新面板内容
        const infoContent = document.querySelector('.skill-info-content');
        if (infoContent) {
            infoContent.innerHTML = `
                <h3>${skill.icon || '🎯'} ${skill.name}</h3>
                <div class="skill-detail-item">
                    <span class="skill-detail-label">等级：</span>
                    ${skill.level}星 (${levelInfo.name}) ${skill.completed ? '✅ 已掌握' : ''}
                </div>
                <div class="skill-detail-item">
                    <span class="skill-detail-label">状态：</span>
                    ${isLocked ? '<span style="color: #D9534F;">🔒 锁定（父级未达标）</span>' : '<span style="color: #5CB85C;">✅ 可升级</span>'}
                </div>
                <div class="skill-detail-item">
                    <span class="skill-detail-label">父级技能：</span>
                    ${parentInfo}
                </div>
                <div class="skill-detail-item">
                    <span class="skill-detail-label">子级技能：</span>
                    ${childInfo}
                </div>
                <div class="skill-detail-item">
                    <span class="skill-detail-label">描述：</span>
                    ${skill.description || '无描述'}
                </div>
                ${actionsHtml}
            `;
        }
    }

    /**
     * 清空技能信息面板
     */
    clearSkillInfo() {
        const infoPanel = document.getElementById('skillInfo');
        if (!infoPanel) return;
        
        const infoContent = document.querySelector('.skill-info-content');
        if (infoContent) {
            infoContent.innerHTML = '<p style="text-align: center; color: #666; padding: 20px 0;">点击一个技能查看详情</p>';
        }
    }

    /**
     * 更新统计信息
     */
    updateStatistics() {
        const skills = this.getCurrentSkills();
        const total = skills.length;
        
        // 计算已掌握技能数（5星）
        const completed = skills.filter(s => s.completed).length;
        
        // 计算完成率
        const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
        
        // 计算平均等级
        const totalStars = skills.reduce((sum, s) => sum + (s.level || 0), 0);
        const avgCompletion = total > 0 ? (totalStars / total).toFixed(1) : 0;
        
        // 计算锁定技能数
        const locked = skills.filter(s => this.isSkillLocked(s)).length;

        // 更新DOM
        const updateStat = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };

        updateStat('totalSkills', total);
        updateStat('completedSkills', completed);
        updateStat('completionRate', `${completionRate}%`);
        updateStat('avgCompletion', `${avgCompletion}星`);
        updateStat('lockedSkills', locked);
    }
}

// ==================== 初始化系统 ====================
let skillTree;
document.addEventListener('DOMContentLoaded', () => {
    skillTree = new SkillTreeManager();
    // 暴露到全局，方便HTML内调用
    window.skillTree = skillTree;
});