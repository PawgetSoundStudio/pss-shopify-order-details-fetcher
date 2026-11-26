import 'dotenv/config';
import readline from 'node:readline/promises';
import fs, { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import '@shopify/shopify-api/adapters/node';
import {shopifyApi, ApiVersion} from '@shopify/shopify-api';
import { type Item, type Order } from './models.ts';
import { LaminateType, MaterialType, WhiteInkBehaviour } from './enums.ts';
import { getOptionalValueForItemWithKey, getRequiredValueForItemWithKey, getUploadlyImagesForFieldName, letterFromIndex, stripNonNumbers } from './helpers.ts';

const apiKey = process.env['API_KEY'] ?? null;
const apiSecretKey = process.env['API_SECRET'] ?? null;
const shopName = process.env['SHOP_NAME'] ?? null;
const baseFolder = process.env['BASE_FOLDER'] ?? null;

if (apiKey === null || apiSecretKey === null || shopName === null || baseFolder === null) {
    throw new Error("One or more required environment variables missing. Did you fill out the .env?");
} 

const shopify = shopifyApi({
  apiKey,
  apiSecretKey,
  scopes: ['read_products','read_orders', 'read_customers'],
  hostName: 'localhost',
  apiVersion: ApiVersion.October26,
  isEmbeddedApp: false,
  _logDisabledFutureFlags: false
});
const auth = await shopify.auth.clientCredentials({
    shop: shopName
});
const {session} = auth;
const adminApi = new shopify.clients.Graphql({session});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
const id = await rl.question("What order do you want to get details for? ");
if (id == null || id.length == 0) {
    throw new Error("No id provided!");
}
rl.close();

const order = await adminApi.request(
    `query OrderInfo($orderId: String!) {
        orders(first: 1, query: $orderId) {
            edges {
                node {
                    customer {
                        numberOfOrders
                        displayName
                    }
                    discountCodes
                    email
                    id
                    createdAt
                    name
                    lineItems(first: 10) {
                        edges {
                            node {
                            id
                            title
                            quantity
                            variant {
                                id
                                displayName
                                metafields(first: 5, namespace: "custom") {
                                    edges {
                                        node {
                                            id
                                            key
                                            value
                                        }
                                    }
                                }
                            }
                            customAttributes {
                                key
                                value
                            }
                            lineItemGroup {
                                customAttributes {
                                        key
                                        value
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }`,
    {
        "variables": {
            "orderId": `name:${id}`
        }
    }
);
const details = order.data["orders"]["edges"][0]["node"];
console.log(JSON.stringify(details, null, 2));
const storage: Order = {
    id,
    date: details["createdAt"],
    discountCodes: details["discountCodes"],
    customer: {
        name: details["customer"]["displayName"],
        numberOfOrders: details["customer"]["numberOfOrders"],
        email: details["email"],
    },
    items: (details["lineItems"]["edges"] as Array<any>).map(e => {
        const lineItem: any = e["node"];
        const productVariant: any = lineItem["variant"];
        const customAttributes = lineItem["customAttributes"];
        const variantMetafields = productVariant["metafields"]["edges"];
        const groupAttributes = lineItem["lineItemGroup"] ? lineItem["lineItemGroup"]["customAttributes"] : [];
        return {
            width: stripNonNumbers(getRequiredValueForItemWithKey([customAttributes, groupAttributes], "Width")),
            height: stripNonNumbers(getRequiredValueForItemWithKey([customAttributes, groupAttributes], "Height")),
            itemQuantity: lineItem["quantity"],
            stickerQuantity: getRequiredValueForItemWithKey([customAttributes, groupAttributes], "Sticker Count"),
            originalImageUrls: getUploadlyImagesForFieldName([customAttributes, groupAttributes], "Upload Sticker Image"),
            baseMaterial: MaterialType.fromAttribute(lineItem["title"]),
            laminateMaterial: LaminateType.fromAttribute(getOptionalValueForItemWithKey([customAttributes, groupAttributes], "Finish")),
            // shape: string;
            borderSize: getRequiredValueForItemWithKey([customAttributes, groupAttributes], "Border Size"),
            // TODO pull tab/accessibility options
            whiteInkBehaviour: WhiteInkBehaviour.fromAttribute(getOptionalValueForItemWithKey([customAttributes, groupAttributes], "White Color")),
            instructions: getRequiredValueForItemWithKey([customAttributes, groupAttributes], "Instructions"),
            socialMediaPosting: (() => {
                const str = getOptionalValueForItemWithKey([customAttributes, groupAttributes], "Social Media");
                return str != undefined && str.length > 0;
             })(),
            socialMediaHandle: getOptionalValueForItemWithKey([customAttributes, groupAttributes], "Social Media Handle"),
        } as Item;
    }).reduce((arr, item, i) => ({...arr, [letterFromIndex(i)]: item}), {})
};

//create directory
const folder = path.join(baseFolder, id);
await fs.mkdir(folder);

//download images
for (var key in storage.items) {
    const item = storage.items[key];
    for (let i = 0; i < item.originalImageUrls.length; i++) {
        const extension = item.originalImageUrls[i].substring(item.originalImageUrls[i].lastIndexOf('.')+1);
        const name = `${key}${item.originalImageUrls.length > 1 ? i : ''}.${extension}`;

        const outPath = path.join(folder, name);
        const { body } = await fetch(item.originalImageUrls[i]);
        await writeFile(outPath, Readable.fromWeb(body));
    }
}

//postprocess (ppi for requested size)


//write storage
const out = JSON.stringify(storage, null, 2);
console.log(out);
const outPath = path.join(folder, "details.json");
await writeFile(outPath, out);