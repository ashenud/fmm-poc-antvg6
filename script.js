// AntV G6 Scholarship Network Visualization
// Advanced graph visualization with multiple layouts and interactions

(function () {
    'use strict';

    let graph;
    let fisheyeEnabled = false;
    let tooltipEnabled = true;
    let currentLayout = 'radial';

    // Color schemes
    const colors = {
        root: '#ff6b9d',
        category: '#a29bfe',
        subcategory: '#ff9ff3',
        leaf: '#ffc8dd',
        badge: '#74b9ff',
        edge: 'rgba(162, 155, 254, 0.3)',
        edgeActive: 'rgba(255, 107, 157, 0.8)'
    };

    // Load data and initialize
    fetch('data.json')
        .then(response => response.json())
        .then(data => {
            const graphData = processHierarchicalData(data);
            initializeGraph(graphData);
            setupControls();
        });

    function processHierarchicalData(rootData) {
        const nodes = [];
        const edges = [];
        let nodeId = 0;

        function traverse(node, parentId, depth, categoryName) {
            const currentId = `node-${nodeId++}`;
            const hasChildren = node.children && node.children.length > 0;

            // Calculate node properties - increased sizes
            let size = 40;
            let color = colors.leaf;
            let type = 'leaf';

            if (depth === 0) {
                size = 120;
                color = colors.root;
                type = 'root';
            } else if (depth === 1) {
                size = 70;
                color = colors.category;
                type = 'category';
                categoryName = node.name;
            } else if (hasChildren) {
                size = 50;
                color = colors.subcategory;
                type = 'subcategory';
            }

            // Calculate total value
            let totalValue = node.value || 0;
            if (hasChildren) {
                totalValue = node.children.reduce((sum, child) =>
                    sum + (child.value || calcTotal(child)), 0);
            }

            nodes.push({
                id: currentId,
                label: node.name,
                value: node.value,
                total: totalValue,
                depth: depth,
                type: type,
                category: categoryName || 'Root',
                size: size,
                color: color,
                hasChildren: hasChildren,
                style: {
                    fill: color,
                    stroke: darkenColor(color, 0.2),
                    lineWidth: 2,
                    shadowColor: color,
                    shadowBlur: 10,
                    shadowOffsetX: 0,
                    shadowOffsetY: 0
                },
                labelCfg: {
                    style: {
                        fill: '#fff',
                        fontSize: depth === 0 ? 18 : depth === 1 ? 15 : 13,
                        fontWeight: depth <= 1 ? 'bold' : 600
                    }
                }
            });

            // Add badge for leaf nodes
            if (!hasChildren && node.value) {
                const badgeId = `badge-${currentId}`;
                nodes.push({
                    id: badgeId,
                    label: formatNumber(node.value),
                    type: 'badge',
                    size: 35,
                    color: colors.badge,
                    depth: depth + 1,
                    parentNode: currentId,
                    style: {
                        fill: colors.badge,
                        stroke: '#fff',
                        lineWidth: 2
                    },
                    labelCfg: {
                        style: {
                            fill: '#fff',
                            fontSize: 12,
                            fontWeight: 'bold'
                        }
                    }
                });

                edges.push({
                    source: currentId,
                    target: badgeId,
                    type: 'badge-line',
                    style: {
                        stroke: colors.badge,
                        lineWidth: 2,
                        opacity: 0.5,
                        endArrow: false
                    }
                });
            }

            // Create edge to parent
            if (parentId !== null) {
                edges.push({
                    source: parentId,
                    target: currentId,
                    type: depth === 1 ? 'primary' : 'secondary',
                    style: {
                        stroke: colors.edge,
                        lineWidth: depth === 1 ? 2.5 : 1.5,
                        opacity: 0.4,
                        endArrow: false
                    }
                });
            }

            // Process children
            if (hasChildren) {
                node.children.forEach(child => {
                    traverse(child, currentId, depth + 1, categoryName);
                });
            }
        }

        function calcTotal(node) {
            if (node.value) return node.value;
            if (node.children) {
                return node.children.reduce((sum, child) => sum + calcTotal(child), 0);
            }
            return 0;
        }

        traverse(rootData, null, 0, null);
        return { nodes, edges };
    }

    function initializeGraph(data) {
        const container = document.getElementById('container');
        const width = container.scrollWidth;
        const height = container.scrollHeight || 800;

        // Configure graph
        graph = new G6.Graph({
            container: 'container',
            width: width,
            height: height,
            modes: {
                default: [
                    'drag-canvas',
                    'zoom-canvas',
                    {
                        type: 'drag-node',
                        enableDelegate: true
                    }
                ]
            },
            layout: {
                type: 'radial',
                unitRadius: 100,
                linkDistance: 50,
                nodeSpacing: 60,
                preventOverlap: true,
                strictRadial: false,
                sortBy: 'depth',
                sortStrength: 10
            },
            defaultNode: {
                type: 'circle',
                size: 40,
                style: {
                    cursor: 'pointer'
                },
                // Add collision padding
                anchorPoints: [[0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]
            },
            defaultEdge: {
                type: 'line',
                style: {
                    cursor: 'default'
                }
            },
            nodeStateStyles: {
                hover: {
                    lineWidth: 3,
                    shadowBlur: 20,
                    shadowColor: '#6c5ce7'
                },
                selected: {
                    lineWidth: 4,
                    shadowBlur: 25,
                    shadowColor: '#ff6b9d',
                    stroke: '#ff6b9d'
                }
            },
            edgeStateStyles: {
                hover: {
                    stroke: colors.edgeActive,
                    lineWidth: 3,
                    opacity: 0.8
                }
            }
        });

        // Load data
        graph.data(data);
        graph.render();

        // Add interactions
        setupGraphInteractions();

        // Fit view after render
        setTimeout(() => {
            graph.fitView(50);
        }, 500);

        // Handle window resize
        window.addEventListener('resize', () => {
            if (!graph || graph.get('destroyed')) return;
            const container = document.getElementById('container');
            graph.changeSize(container.scrollWidth, container.scrollHeight || 800);
            graph.fitView(50);
        });
    }

    function setupGraphInteractions() {
        const tooltip = document.getElementById('tooltip');

        // Mouse enter node
        graph.on('node:mouseenter', (evt) => {
            const { item } = evt;
            const model = item.getModel();

            // Set hover state
            graph.setItemState(item, 'hover', true);

            // Highlight connected edges
            const edges = item.getEdges();
            edges.forEach(edge => {
                graph.setItemState(edge, 'hover', true);
            });

            // Show tooltip
            if (tooltipEnabled) {
                showTooltip(evt, model);
            }
        });

        // Mouse leave node
        graph.on('node:mouseleave', (evt) => {
            const { item } = evt;

            // Clear hover state
            graph.setItemState(item, 'hover', false);

            // Clear edge highlights
            const edges = item.getEdges();
            edges.forEach(edge => {
                graph.setItemState(edge, 'hover', false);
            });

            // Hide tooltip
            tooltip.classList.remove('show');
        });

        // Mouse move for tooltip
        graph.on('node:mousemove', (evt) => {
            if (tooltipEnabled) {
                tooltip.style.left = (evt.clientX + 15) + 'px';
                tooltip.style.top = (evt.clientY - 15) + 'px';
            }
        });

        // Click node
        graph.on('node:click', (evt) => {
            const { item } = evt;
            const model = item.getModel();

            // Toggle selected state
            const selected = item.hasState('selected');
            graph.setItemState(item, 'selected', !selected);

            // Focus on node
            if (!selected) {
                graph.focusItem(item, true, {
                    easing: 'easeCubic',
                    duration: 600
                });
            }
        });

        // Edge hover
        graph.on('edge:mouseenter', (evt) => {
            const { item } = evt;
            graph.setItemState(item, 'hover', true);
        });

        graph.on('edge:mouseleave', (evt) => {
            const { item } = evt;
            graph.setItemState(item, 'hover', false);
        });
    }

    function showTooltip(evt, model) {
        const tooltip = document.getElementById('tooltip');

        let html = `<div class="tooltip-title">${model.label}</div>`;
        html += `<div class="tooltip-content">`;
        html += `<p><strong>Type:</strong> ${model.type}</p>`;
        html += `<p><strong>Category:</strong> ${model.category}</p>`;
        html += `<p><strong>Depth:</strong> Level ${model.depth}</p>`;

        if (model.value) {
            html += `<p><strong>Value:</strong> ${formatNumber(model.value)}</p>`;
        }

        if (model.total && model.hasChildren) {
            html += `<p><strong>Total:</strong> ${formatNumber(model.total)}</p>`;
        }

        html += `</div>`;

        tooltip.innerHTML = html;
        tooltip.classList.add('show');
        tooltip.style.left = (evt.clientX + 15) + 'px';
        tooltip.style.top = (evt.clientY - 15) + 'px';
    }

    function setupControls() {
        // Fit view
        document.getElementById('fitView').addEventListener('click', () => {
            graph.fitView(50, {
                easing: 'easeCubic',
                duration: 600
            });
        });

        // Toggle fisheye
        document.getElementById('toggleFisheye').addEventListener('click', () => {
            fisheyeEnabled = !fisheyeEnabled;
            const btn = document.getElementById('toggleFisheye');
            btn.textContent = `Fisheye: ${fisheyeEnabled ? 'ON' : 'OFF'}`;

            if (fisheyeEnabled) {
                const fisheye = new G6.Fisheye({
                    trigger: 'mousemove',
                    d: 200,
                    r: 200,
                    scaleRBy: 'wheel'
                });
                graph.addPlugin(fisheye);
            } else {
                const plugins = graph.get('plugins');
                plugins.forEach(plugin => {
                    if (plugin.constructor.name === 'Fisheye') {
                        graph.removePlugin(plugin);
                    }
                });
            }
        });

        // Toggle tooltip
        document.getElementById('toggleTooltip').addEventListener('click', () => {
            tooltipEnabled = !tooltipEnabled;
            const btn = document.getElementById('toggleTooltip');
            btn.textContent = `Tooltip: ${tooltipEnabled ? 'ON' : 'OFF'}`;

            if (!tooltipEnabled) {
                document.getElementById('tooltip').classList.remove('show');
            }
        });

        // Layout type change
        document.getElementById('layoutType').addEventListener('change', (e) => {
            const layoutType = e.target.value;
            currentLayout = layoutType;

            let layoutConfig = {};

            switch (layoutType) {
                case 'radial':
                    layoutConfig = {
                        type: 'radial',
                        unitRadius: 100,
                        linkDistance: 50,
                        nodeSpacing: 60,
                        preventOverlap: true,
                        strictRadial: false
                    };
                    break;
                case 'circular':
                    layoutConfig = {
                        type: 'circular',
                        radius: 350,
                        divisions: 6,
                        ordering: 'degree',
                        preventOverlap: true
                    };
                    break;
                case 'force':
                    layoutConfig = {
                        type: 'force',
                        preventOverlap: true,
                        linkDistance: 60,
                        nodeStrength: -500,
                        edgeStrength: 0.4,
                        collideStrength: 1,
                        nodeSpacing: 80
                    };
                    break;
                case 'dagre':
                    layoutConfig = {
                        type: 'dagre',
                        rankdir: 'TB',
                        nodesep: 50,
                        ranksep: 100
                    };
                    break;
            }

            graph.updateLayout(layoutConfig);

            setTimeout(() => {
                graph.fitView(50, {
                    easing: 'easeCubic',
                    duration: 600
                });
            }, 300);
        });

        // Category highlight
        document.getElementById('highlightCategory').addEventListener('change', (e) => {
            const category = e.target.value;
            const nodes = graph.getNodes();

            if (!category) {
                // Reset all nodes
                nodes.forEach(node => {
                    const model = node.getModel();
                    graph.updateItem(node, {
                        style: {
                            ...model.style,
                            opacity: 1
                        }
                    });
                });
            } else {
                // Highlight selected category
                nodes.forEach(node => {
                    const model = node.getModel();
                    const opacity = model.category === category || model.label === category ? 1 : 0.2;

                    graph.updateItem(node, {
                        style: {
                            ...model.style,
                            opacity: opacity
                        }
                    });
                });
            }
        });
    }

    function formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(0) + 'k';
        return num.toString();
    }

    function darkenColor(color, amount) {
        // Simple color darkening
        const col = parseInt(color.substring(1), 16);
        const amt = Math.round(2.55 * amount * 100);
        const R = (col >> 16) - amt;
        const G = (col >> 8 & 0x00FF) - amt;
        const B = (col & 0x0000FF) - amt;
        return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
            (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
            (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
    }

})();

