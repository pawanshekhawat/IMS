import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Upload, 
  Link as LinkIcon, 
  X, 
  Barcode as BarcodeIcon, 
  Tag, 
  RotateCw
} from 'lucide-react';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import type { Product, Supplier } from '../types';
import { dataService } from '../services/dataService';
import { getEffectivePriceLots } from '../utils/priceLots';
import { PriceLotsBadge } from '../components/common/PriceLotsBadge';

interface ProductCrudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  productToEdit?: Product | null;
  suppliers: Supplier[];
  defaultIsNonGst?: boolean;
}

const CATEGORIES = [
  'Chandeliers',
  'COB & Downlights',
  'Track Lighting',
  'Strip & Profile Lights',
  'Drivers & Power',
  'Outdoor & Facade',
  'Decorative Pendants',
  'Switches & Automation',
  'Bulbs & Tubes',
  'Conduit',
  'Modular Box',
  'Fan',
  'Other Fixtures'
];

const CATEGORY_PREFIXES: Record<string, string> = {
  'Chandeliers': 'CH',
  'COB & Downlights': 'COB',
  'Track Lighting': 'TRK',
  'Strip & Profile Lights': 'STR',
  'Drivers & Power': 'DRV',
  'Outdoor & Facade': 'WAL',
  'Decorative Pendants': 'PND',
  'Switches & Automation': 'SW',
  'Bulbs & Tubes': 'BLB',
  'Conduit': 'CND',
  'Modular Box': 'MBX',
  'Fan': 'FAN',
  'Other Fixtures': 'FX',
};

const UNITS = [
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'meters', label: 'Meters (m)' },
  { value: 'rolls', label: 'Rolls (5m/10m)' },
  { value: 'sets', label: 'Sets' },
  { value: 'boxes', label: 'Boxes' },
];

export const ProductCrudModal: React.FC<ProductCrudModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  productToEdit,
  suppliers,
  defaultIsNonGst = false,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: CATEGORIES[0],
    description: '',
    costPrice: 0,
    sellingPrice: 0,
    stockQuantity: 0,
    minStockLevel: 5,
    unit: 'pcs',
    location: '',
    supplierId: suppliers[0]?.id || '',
    imageUrl: '',
    isNonGst: defaultIsNonGst,
  });

  const [categoryOptions, setCategoryOptions] = useState<string[]>(CATEGORIES);
  const [unitOptions, setUnitOptions] = useState<{ value: string; label: string }[]>(UNITS);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [isAddingUnit, setIsAddingUnit] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    dataService.getProductCategories()
      .then(list => setCategoryOptions(list))
      .catch(() => setCategoryOptions(CATEGORIES));
    dataService.getProductUnits()
      .then(list => setUnitOptions(list))
      .catch(() => setUnitOptions(UNITS));
    setIsAddingCategory(false);
    setNewCategoryName('');
    setIsAddingUnit(false);
    setNewUnitName('');
  }, [isOpen]);

  // SKU Auto-generator function
  const generateSku = (category: string, nonGst = false) => {
    const cleanAlpha = category.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3);
    const prefix = CATEGORY_PREFIXES[category] || (cleanAlpha || 'LGT');
    const randomNum = Math.floor(100 + Math.random() * 900);
    return `${nonGst ? 'NGT' : 'LGT'}-${prefix}-${randomNum}`;
  };

  const handleSaveNewCategory = async () => {
    const clean = newCategoryName.trim();
    if (!clean) return;
    setSavingCategory(true);
    try {
      const updatedList = await dataService.addProductCategory(clean);
      const matched = updatedList.find(c => c.toLowerCase() === clean.toLowerCase()) || clean;
      setCategoryOptions(updatedList);
      handleCategoryChange(matched);
      setIsAddingCategory(false);
      setNewCategoryName('');
    } catch (err: any) {
      setError(err?.message || 'Failed to add category');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveNewUnit = async () => {
    const clean = newUnitName.trim();
    if (!clean) return;
    setSavingUnit(true);
    try {
      const updatedList = await dataService.addProductUnit(clean, clean);
      setUnitOptions(updatedList);
      setFormData(prev => ({ ...prev, unit: clean }));
      setIsAddingUnit(false);
      setNewUnitName('');
    } catch (err: any) {
      setError(err?.message || 'Failed to add unit');
    } finally {
      setSavingUnit(false);
    }
  };

  // Barcode Auto-generator function (12-digit Indian Retail EAN/UPC style)
  const generateBarcode = () => {
    const randomDigits = Math.floor(100000000 + Math.random() * 900000000);
    return `890${randomDigits}`;
  };

  useEffect(() => {
    if (productToEdit) {
      setFormData({
        name: productToEdit.name,
        sku: productToEdit.sku,
        barcode: productToEdit.barcode || '',
        category: productToEdit.category,
        description: productToEdit.description || '',
        costPrice: productToEdit.costPrice,
        sellingPrice: productToEdit.sellingPrice,
        stockQuantity: productToEdit.stockQuantity,
        minStockLevel: productToEdit.minStockLevel,
        unit: productToEdit.unit,
        location: productToEdit.location || '',
        supplierId: productToEdit.supplierId || suppliers[0]?.id || '',
        imageUrl: productToEdit.imageUrl || '',
        isNonGst: Boolean(productToEdit.isNonGst),
      });
      // If editing product with existing data URL or web url, set appropriate mode
      if (productToEdit.imageUrl?.startsWith('data:')) {
        setImageMode('upload');
      } else if (productToEdit.imageUrl) {
        setImageMode('url');
      }
    } else {
      // Auto-generate fresh SKU & Barcode for new item
      const initialCat = CATEGORIES[0];
      setFormData({
        name: '',
        sku: generateSku(initialCat, defaultIsNonGst),
        barcode: generateBarcode(),
        category: initialCat,
        description: '',
        costPrice: 0,
        sellingPrice: 0,
        stockQuantity: 10,
        minStockLevel: 4,
        unit: 'pcs',
        location: 'Aisle 1 - Shelf A',
        supplierId: suppliers[0]?.id || '',
        imageUrl: '',
        isNonGst: defaultIsNonGst,
      });
      setImageMode('upload');
    }
    setError('');
  }, [productToEdit, isOpen, suppliers, defaultIsNonGst]);

  // Handle Category Change (Optionally auto-update SKU prefix if adding fresh product)
  const handleCategoryChange = (newCat: string) => {
    if (!productToEdit) {
      setFormData(prev => ({
        ...prev,
        category: newCat,
        sku: generateSku(newCat, prev.isNonGst),
      }));
    } else {
      setFormData(prev => ({ ...prev, category: newCat }));
    }
  };

  // File Upload Handler (Converts selected image file to Base64 data URL)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WebP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image size should be less than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormData(prev => ({ ...prev, imageUrl: reader.result as string }));
        setError('');
      }
    };
    reader.onerror = () => {
      setError('Failed to read image file');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setFormData(prev => ({ ...prev, imageUrl: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('Product name is required');
      return;
    }
    if (formData.sellingPrice < 0 || formData.costPrice < 0) {
      setError('Prices cannot be negative');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const selectedSupplier = suppliers.find(s => s.id === formData.supplierId);
      const payload = {
        ...formData,
        sku: formData.sku.trim() || generateSku(formData.category, formData.isNonGst),
        barcode: formData.barcode.trim() || generateBarcode(),
        costPrice: Number(formData.costPrice),
        sellingPrice: Number(formData.sellingPrice),
        stockQuantity: Number(formData.stockQuantity),
        minStockLevel: Number(formData.minStockLevel),
        supplierName: selectedSupplier ? selectedSupplier.name : undefined,
        isNonGst: formData.isNonGst,
      };

      if (productToEdit) {
        await dataService.updateProduct(productToEdit.id, payload);
      } else {
        await dataService.createProduct(payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save product');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={productToEdit ? 'Edit Product Item' : 'Add New Lighting Product'}
      subtitle={productToEdit ? `Updating details for ${productToEdit.name}` : 'Auto-generate SKU & Barcode, upload photo, and set showroom pricing'}
      maxWidth="720px"
      footer={
        <>
          <Button variant="outlined" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} isLoading={loading} type="button">
            {productToEdit ? 'Update Product' : 'Save to Inventory'}
          </Button>
        </>
      }
    >
      {error && (
        <div style={{
          padding: '10px 14px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--color-danger-bg)',
          color: 'var(--color-danger)',
          fontSize: '13px',
          fontWeight: 700,
        }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* Product Tax Section Switcher */}
        <div style={{
          padding: '10px 14px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: formData.isNonGst ? '#FFFBEB' : '#ECFDF5',
          border: `1.5px solid ${formData.isNonGst ? '#FCD34D' : '#86EFAC'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}>
          <div>
            <div style={{ fontSize: '12.5px', fontWeight: 800, color: formData.isNonGst ? '#92400E' : '#065F46' }}>
              {formData.isNonGst ? 'Without GST Product (Non-GST Catalog)' : 'GST Product (Standard Taxable Catalog)'}
            </div>
            <div style={{ fontSize: '11px', color: formData.isNonGst ? '#B45309' : '#047857' }}>
              {formData.isNonGst
                ? 'Listed under Without GST Products & Without GST Billing (excluded from GSTR-1)'
                : 'Listed under main Products catalog & GST Tax Invoice billing'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() =>
                setFormData(prev => ({
                  ...prev,
                  isNonGst: false,
                  sku: !productToEdit ? generateSku(prev.category, false) : prev.sku,
                }))
              }
              style={{
                padding: '5px 12px',
                borderRadius: '9999px',
                border: '1px solid',
                borderColor: !formData.isNonGst ? '#064D3D' : '#CBD5E1',
                backgroundColor: !formData.isNonGst ? '#064D3D' : '#FFFFFF',
                color: !formData.isNonGst ? '#FFFFFF' : '#475569',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              GST Product
            </button>
            <button
              type="button"
              onClick={() =>
                setFormData(prev => ({
                  ...prev,
                  isNonGst: true,
                  sku: !productToEdit ? generateSku(prev.category, true) : prev.sku,
                }))
              }
              style={{
                padding: '5px 12px',
                borderRadius: '9999px',
                border: '1px solid',
                borderColor: formData.isNonGst ? '#D97706' : '#CBD5E1',
                backgroundColor: formData.isNonGst ? '#D97706' : '#FFFFFF',
                color: formData.isNonGst ? '#FFFFFF' : '#475569',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Without GST
            </button>
          </div>
        </div>

        {/* Basic Information */}
        <Input
          label="Product Name & Specification *"
          placeholder="e.g. 15W Surface COB Downlight (Deep Anti-Glare 4000K)"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />

        {/* Category & Unit */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '16px', alignItems: 'start' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-neutral-700)' }}>Category</span>
              <button
                type="button"
                onClick={() => setIsAddingCategory(v => !v)}
                style={{
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  fontSize: '11.5px',
                  fontWeight: 700,
                  color: 'var(--color-primary-800)',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                {isAddingCategory ? 'Cancel' : '+ Add Category'}
              </button>
            </div>
            {isAddingCategory ? (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <Input
                  placeholder="New category name..."
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={savingCategory}
                  onClick={() => void handleSaveNewCategory()}
                >
                  Save
                </Button>
              </div>
            ) : (
              <Select
                value={formData.category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                options={
                  (categoryOptions.some(c => c === formData.category)
                    ? categoryOptions
                    : [formData.category, ...categoryOptions]
                  ).map(c => ({ value: c, label: c }))
                }
              />
            )}
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-neutral-700)' }}>Measurement Unit</span>
              <button
                type="button"
                onClick={() => setIsAddingUnit(v => !v)}
                style={{
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  fontSize: '11.5px',
                  fontWeight: 700,
                  color: 'var(--color-primary-800)',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                {isAddingUnit ? 'Cancel' : '+ Add Unit'}
              </button>
            </div>
            {isAddingUnit ? (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <Input
                  placeholder="e.g. bundles"
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  isLoading={savingUnit}
                  onClick={() => void handleSaveNewUnit()}
                >
                  Save
                </Button>
              </div>
            ) : (
              <Select
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                options={
                  unitOptions.some(u => u.value === formData.unit)
                    ? unitOptions
                    : [{ value: formData.unit, label: formData.unit }, ...unitOptions]
                }
              />
            )}
          </div>
        </div>

        {/* SKU & Barcode with Auto-Generation Buttons and Context Explanations */}
        <div style={{
          padding: '16px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--color-neutral-200)',
          border: '1px solid var(--color-neutral-300)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--color-neutral-900)' }}>
              Identification: SKU & Barcode Codes
            </span>
            <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
              Auto-generated for instant POS scanning and inventory tracking
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            {/* SKU Code Field */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
                  SKU Code (Internal)
                </label>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, sku: generateSku(formData.category, formData.isNonGst) })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--color-primary-800)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 6px',
                    borderRadius: '4px',
                  }}
                  title="Generate new unique SKU"
                >
                  <Sparkles size={12} />
                  Auto-Generate
                </button>
              </div>
              <Input
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                placeholder="e.g. LGT-CH-195"
                icon={<Tag size={15} />}
              />
              <p style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '4px' }}>
                Human-readable code used by staff to search, identify, & order items.
              </p>
            </div>

            {/* Barcode Field */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
                  Barcode (POS Scanner)
                </label>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, barcode: generateBarcode() })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--color-primary-800)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 6px',
                    borderRadius: '4px',
                  }}
                  title="Generate new numeric barcode"
                >
                  <RotateCw size={12} />
                  Auto-Generate
                </button>
              </div>
              <Input
                value={formData.barcode}
                onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                placeholder="e.g. 890738195601"
                icon={<BarcodeIcon size={15} />}
              />
              <p style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '4px' }}>
                12-digit number read by handheld POS barcode scanners & printed on labels.
              </p>
            </div>
          </div>
        </div>

        {/* Pricing */}
        {productToEdit && getEffectivePriceLots(productToEdit).length > 1 && (
          <div style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            fontSize: '12px',
            color: '#92400E',
          }}>
            <div style={{ fontWeight: 800 }}>
              Active Stock by Price Lot ({getEffectivePriceLots(productToEdit).length} rates):
            </div>
            <PriceLotsBadge product={productToEdit} showCost />
            <div style={{ marginTop: '4px', fontSize: '11px', opacity: 0.9 }}>
              Use "Adjust Stock" or "Purchase Orders" to add stock at a new rate without changing existing lot prices.
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <Input
            label="Wholesale Cost Price (₹)"
            type="number"
            min="0"
            step="1"
            value={formData.costPrice}
            onChange={(e) => setFormData({ ...formData, costPrice: Number(e.target.value) })}
          />
          <Input
            label="Retail Selling Price / MRP (₹) *"
            type="number"
            min="0"
            step="1"
            value={formData.sellingPrice}
            onChange={(e) => setFormData({ ...formData, sellingPrice: Number(e.target.value) })}
            required
          />
        </div>

        {/* Stock & Location */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
          <Input
            label="Opening Stock"
            type="number"
            min="0"
            value={formData.stockQuantity}
            onChange={(e) => setFormData({ ...formData, stockQuantity: Number(e.target.value) })}
          />
          <Input
            label="Low Stock Alert Qty"
            type="number"
            min="1"
            value={formData.minStockLevel}
            onChange={(e) => setFormData({ ...formData, minStockLevel: Number(e.target.value) })}
          />
          <Input
            label="Showroom Shelf / Rack"
            placeholder="e.g. Rack 4 - Bin 02"
            value={formData.location}
            onChange={(e) => setFormData({ ...formData, location: e.target.value })}
          />
        </div>

        {/* Primary Supplier */}
        <Select
          label="Primary Vendor / Supplier"
          value={formData.supplierId}
          onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
          options={suppliers.map(s => ({ value: s.id, label: `${s.name} (${s.contactPerson})` }))}
        />

        {/* Image Attachment: File Upload OR Web URL */}
        <div style={{
          padding: '16px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: '#FFFFFF',
          border: '1px solid var(--color-neutral-300)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-900)' }}>
              Product Image Attachment
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setImageMode('upload')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  border: '1px solid var(--color-neutral-300)',
                  backgroundColor: imageMode === 'upload' ? 'var(--color-primary-800)' : 'var(--color-neutral-200)',
                  color: imageMode === 'upload' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Upload size={13} color={imageMode === 'upload' ? '#FFFFFF' : 'currentColor'} />
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setImageMode('url')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  border: '1px solid var(--color-neutral-300)',
                  backgroundColor: imageMode === 'url' ? 'var(--color-primary-800)' : 'var(--color-neutral-200)',
                  color: imageMode === 'url' ? '#FFFFFF' : 'var(--color-neutral-700)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <LinkIcon size={13} color={imageMode === 'url' ? '#FFFFFF' : 'currentColor'} />
                Web URL Link
              </button>
            </div>
          </div>

          {/* Mode 1: File Upload */}
          {imageMode === 'upload' && (
            <div>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/png, image/jpeg, image/webp"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
                id="product-image-file-input"
              />
              <label
                htmlFor="product-image-file-input"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '20px',
                  borderRadius: 'var(--radius-md)',
                  border: '2px dashed var(--color-neutral-400)',
                  backgroundColor: 'var(--color-neutral-100)',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease',
                  textAlign: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-primary-50)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-neutral-100)')}
              >
                <Upload size={24} color="var(--color-primary-800)" style={{ marginBottom: '8px' }} />
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-800)' }}>
                  Click to select image file from computer
                </span>
                <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)', marginTop: '2px' }}>
                  Supports PNG, JPG, JPEG, WebP (saves directly in offline local database)
                </span>
              </label>
            </div>
          )}

          {/* Mode 2: Web URL */}
          {imageMode === 'url' && (
            <Input
              placeholder="Paste public image link (e.g. https://cdn.shopify.com/...)"
              value={formData.imageUrl}
              onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
              icon={<LinkIcon size={16} />}
            />
          )}

          {/* Live Thumbnail Preview */}
          {formData.imageUrl && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--color-neutral-200)',
              border: '1px solid var(--color-neutral-300)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: 'var(--radius-sm)',
                  overflow: 'hidden',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid var(--color-neutral-300)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <img
                    src={formData.imageUrl}
                    alt="Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <div>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-900)', display: 'block' }}>
                    Image Attached
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--color-neutral-500)' }}>
                    {formData.imageUrl.startsWith('data:') ? 'Local file uploaded (Base64 offline)' : 'Remote web CDN URL'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRemoveImage}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid var(--color-danger)',
                  color: 'var(--color-danger)',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <X size={13} />
                Remove
              </button>
            </div>
          )}
        </div>

        {/* Description / Tech Specs */}
        <Input
          label="Item Description / Technical Specifications"
          placeholder="e.g. Warm White 3000K, Bridgelux COB Chip, 2 Years Warranty, Die-Cast Aluminium"
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
        />
      </form>
    </Modal>
  );
};
