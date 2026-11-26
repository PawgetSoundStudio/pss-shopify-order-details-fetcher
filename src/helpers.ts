/**
 * Get the value of an item from an array of {key, value} objects where the object has the specified key.
 * Useful for processing custom attributes and metafields.
 */
export function getRequiredValueForItemWithKey(arrays: {key: string, value: string}[][], key: string): string {
    var ret = getOptionalValueForItemWithKey(arrays, key);
    if (ret == undefined)
        throw new Error(`Couldn't find a value for item with key "${key}"!`);
    return ret;
}

export function getOptionalValueForItemWithKey(arrays: {key: string, value: string}[][], key: string): string | undefined {
    for (const array of arrays) {
        if (array.findIndex(i => i.key == key) !== -1)
            return array.find(i => i.key == key)?.value;
    }
}

/**
 * Get the list of uploaded image direct URLs from an Uploadly field name.
 */
export function getUploadlyImagesForFieldName(customAttributeArrays: {key: string, value: string}[][], fieldName: string): string[] {
    let flag = true;
    let i = 1;
    let ret: string[] = [];
    while (flag) {
        const testKey = `_${fieldName} ${i} (Direct Link)`;
        var test = getOptionalValueForItemWithKey(customAttributeArrays,testKey);
        if (test != undefined) {
            ret.push(test);
            i++;
        } else {
            flag = false;
        }
    }
    return ret;
}

/**
 * Strip all non number characters and parse to float.
 */
export function stripNonNumbers(input: string | null): number | null {
    if (input == null) return null;
    return Number.parseFloat(input.replace(/\D\./g,''));
}

/**
 * Get the alphabet letter from the zero-indexed string.
 * 0>A, 1>B, 2>C, etc
 */
export function letterFromIndex(index: number): string {
    //https://stackoverflow.com/a/36129812
    return (index + 10).toString(36).toUpperCase();
}

