import { NextResponse } from 'next/server'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'
import { requireApiAuth } from '@/lib/auth/rbac'
import {
  getAdminShopOverview,
  getPublicShopCatalog,
  createShopProduct,
  updateShopProduct,
  deleteOrArchiveShopProducts,
  bulkUpdateShopPrices,
  manageShopCategory,
  placeShopOrder,
  updateShopOrderStatus,
} from '@/lib/pickleball/service'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view')

    if (view === 'admin') {
      const session = await getSession()
      if (!session || !hasPickleballStaffAccess(session)) {
        return NextResponse.json(
          { error: 'Unauthorized: Admin login required to view shop management data.' },
          { status: 403 }
        )
      }
      const overview = await getAdminShopOverview()
      return NextResponse.json(overview)
    }

    const catalog = await getPublicShopCatalog()
    return NextResponse.json(catalog)
  } catch (error) {
    console.error('Error in GET /api/pickleball/shop:', error)
    return NextResponse.json({ error: 'Failed to load shop data.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    // Customer checkout order placement requires login
    if (body.action === 'place_order') {
      const auth = await requireApiAuth()
      if (!auth.ok) return auth.response

      const result = await placeShopOrder({
        userId: auth.userId,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: body.customerEmail,
        notes: body.notes,
        paymentMethod: body.paymentMethod,
        items: body.items,
      })

      if (!result.success) {
        return NextResponse.json({ error: result.error || 'Order failed.' }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    // All other mutations require verified Admin/Staff access
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    if (body.action === 'bulk_price_update') {
      const result = await bulkUpdateShopPrices({
        ids: body.ids,
        operation: body.operation === 'decrease' ? 'decrease' : 'increase',
        mode: body.mode === 'fixed' ? 'fixed' : 'percent',
        value: Number(body.value),
      })
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    if (body.action === 'manage_category') {
      const result = await manageShopCategory({
        action: body.categoryAction || 'add',
        id: body.id,
        name: body.name,
      })
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    // Default POST action: Create Product
    const result = await createShopProduct(body)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to add product.' }, { status: 400 })
    }
    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in POST /api/pickleball/shop:', error)
    return NextResponse.json({ error: 'Failed to process shop request.' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    if (body.action === 'update_order_status') {
      if (!body.orderId || !body.status) {
        return NextResponse.json({ error: 'Order ID and status are required.' }, { status: 400 })
      }
      const result = await updateShopOrderStatus(String(body.orderId), body.status)
      if (!result.success) {
        return NextResponse.json({ error: result.error || 'Failed to update order status.' }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    if (body.action === 'bulk_price_update') {
      const result = await bulkUpdateShopPrices({
        ids: body.ids,
        operation: body.operation === 'decrease' ? 'decrease' : 'increase',
        mode: body.mode === 'fixed' ? 'fixed' : 'percent',
        value: Number(body.value),
      })
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    if (body.action === 'manage_category') {
      const result = await manageShopCategory({
        action: body.categoryAction || 'rename',
        id: body.id,
        name: body.name,
      })
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    const productId = body.id || body.productId
    if (!productId) {
      return NextResponse.json({ error: 'Product ID is required.' }, { status: 400 })
    }

    const updates = body.updates && typeof body.updates === 'object' ? body.updates : body
    const result = await updateShopProduct(String(productId), updates)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to update product.' }, { status: 400 })
    }
    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in PATCH /api/pickleball/shop:', error)
    return NextResponse.json({ error: 'Failed to update shop record.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required.' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)
    const idParam = searchParams.get('id')
    const categoryIdParam = searchParams.get('categoryId')

    if (categoryIdParam) {
      const result = await manageShopCategory({ action: 'delete', id: categoryIdParam })
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(result)
    }

    let ids: string[] = []
    if (idParam) {
      ids = [idParam]
    } else {
      const body = await request.json().catch(() => null)
      if (body && Array.isArray(body.ids)) {
        ids = body.ids.map(String)
      } else if (body && body.id) {
        ids = [String(body.id)]
      }
    }

    const result = await deleteOrArchiveShopProducts(ids)
    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Failed to delete product.' }, { status: 400 })
    }
    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in DELETE /api/pickleball/shop:', error)
    return NextResponse.json({ error: 'Failed to delete product.' }, { status: 500 })
  }
}
